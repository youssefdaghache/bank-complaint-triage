"""Train on May and June, choose settings on late June, and score once on July."""
import json, sys, time, collections, re
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, confusion_matrix, recall_score, precision_score
from common import *
t0 = time.time(); FINAL = '--final' in sys.argv
rows = [r for r in load(sys.argv[1]) if r['team']]
day = lambda r: r['Date received'][:10]
tr = [r for r in rows if day(r) < '2026-06-16']; va = [r for r in rows if '2026-06-16' <= day(r) < '2026-07-01']; te = [r for r in rows if day(r) >= '2026-07-01']
T = list(RULES['teams']); Y = lambda s: np.array([T.index(r['team']) for r in s])
print('train/val/test', len(tr), len(va), len(te), collections.Counter(r['team'] for r in rows))
vec = TfidfVectorizer(analyzer=tokens, min_df=5, max_df=0.6, sublinear_tf=True, dtype=np.float32)
X = vec.fit_transform([r['text'] for r in tr]); sel = SelectKBest(f_classif, k=min(25000, X.shape[1])).fit(X, Y(tr))
keep = np.sort(sel.get_support(indices=True)); vocab = vec.get_feature_names_out()[keep]; idf = vec.idf_[keep]
v2 = TfidfVectorizer(analyzer=tokens, vocabulary=list(vocab), sublinear_tf=True, dtype=np.float32); v2.idf_ = idf
Xtr, Xva = v2.transform([r['text'] for r in tr]), v2.transform([r['text'] for r in va])
def soft(z): z = z - z.max(1, keepdims=True); e = np.exp(z); return e / e.sum(1, keepdims=True)
best = None
for C in (.3, 1, 3):
    m = LogisticRegression(alpha=1 / C, max_iter=400).fit(Xtr, Y(tr)); a = accuracy_score(Y(va), m.predict(Xva)); print('C', C, 'val accuracy', round(a, 4))
    if best is None or a > best[0]: best = (a, C, m)
m = best[2]; Z = m.decision_function(Xva); y = Y(va)
temp = min(np.arange(.4, 2.5, .05), key=lambda t: -np.log(soft(Z / t)[np.arange(len(y)), y] + 1e-12).mean()); P = soft(Z / temp)
conf, ok = P.max(1), P.argmax(1) == y
thr = next((round(float(t), 2) for t in np.arange(.3, .99, .01) if (conf >= t).any() and ok[conf >= t].mean() >= .90), .95)
print('temperature', round(float(temp), 2), 'threshold', thr, 'val routed alone', round((conf >= thr).mean(), 3), 'accuracy there', round(ok[conf >= thr].mean(), 3), 'secs', round(time.time() - t0))
W = m.coef_ / temp; B = m.intercept_ / temp
model = dict(teams=T, threshold=thr, vocab=list(vocab), idf=[round(float(x), 3) for x in idf], bias=[round(float(x), 4) for x in B], weights=[[int(round(x * 100)) for x in w] for w in W])
(ROOT / 'web/model.json').write_text(json.dumps(model, separators=(',', ':')), encoding='utf-8')
if not FINAL: sys.exit()
KW = {'lending': r'mortgage|loan|lender|escrow|vehicle|servicer', 'payments': r'zelle|cash ?app|paypal|venmo|wire transfer|coinbase', 'cards': r'credit card|card|purchase|merchant', 'accounts': r'.'}
kw = np.array([T.index(next(k for k, p in KW.items() if re.search(p, r['text'] or ' ', re.I | re.S))) for r in te])
Xte = v2.transform([r['text'] for r in te]); y = Y(te)
sim = np.array([(Xte[i:i + 500] @ Xtr.T).max(1).toarray().ravel() for i in range(0, len(te), 500)], dtype=object); sim = np.concatenate(list(sim)).astype(float)
P = soft(Xte @ W.T + B); pr = P.argmax(1); conf = P.max(1); ok = pr == y; u = sim < .9
risk = [find_risks(r['text']) for r in te]; must = {r['id'] for r in RULES['risks'] if r['human']}
short = np.array([len(r['text'].split()) < RULES['min_words'] for r in te]); hr = np.array([any(k in must for k, _ in x) for x in risk])
auto = (conf >= thr) & ~short & ~hr
se = lambda p, n: round(1.96 * (p * (1 - p) / n) ** .5, 4)
rep = dict(test_period='2026-07-01 to 2026-07-31', test_size=len(te), train_size=len(tr), validation_size=len(va), threshold=thr,
  accuracy=round(ok.mean(), 4), margin=se(ok.mean(), len(te)), macro_f1=round(f1_score(y, pr, average='macro'), 4),
  accuracy_without_near_copies=round(ok[u].mean(), 4), near_copies=int((~u).sum()),
  baseline_most_common=round(float((y == np.bincount(Y(tr)).argmax()).mean()), 4), baseline_keywords=round(float((kw == y).mean()), 4),
  top2_accuracy=round(float(np.mean([y[i] in np.argsort(-P[i])[:2] for i in range(len(y))])), 4),
  confident_share=round(float((conf >= thr).mean()), 4), confident_accuracy=round(float(ok[conf >= thr].mean()), 4), unsure_accuracy=round(float(ok[conf < thr].mean()), 4),
  routed_alone_share=round(float(auto.mean()), 4), routed_alone_accuracy=round(float(ok[auto].mean()), 4), sent_to_person_share=round(float(1 - auto.mean()), 4),
  sent_for_risk=round(float(hr.mean()), 4), risk_counts=dict(collections.Counter(k for x in risk for k, _ in x)),
  per_team={T[i]: dict(n=int((y == i).sum()), recall=round(float(ok[y == i].mean()), 3), precision=round(float(ok[pr == i].mean()), 3)) for i in range(len(T))},
  confusion=confusion_matrix(y, pr).tolist(), calibration=[dict(range=f'{a:.1f}-{a+.1:.1f}', n=int(s.sum()), said=round(float(conf[s].mean()), 3), was=round(float(ok[s].mean()), 3)) for a in np.arange(.2, 1, .1) if (s := (conf >= a) & (conf < a + .1 + (a > .85))).sum() > 20])
(ROOT / 'results/test_results.json').write_text(json.dumps(rep, indent=1)); (ROOT / 'web/results.json').write_text(json.dumps(rep))
print(json.dumps(rep, indent=1)); 
import csv
with open(ROOT / 'results/july_predictions.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow('complaint_id date product issue company customer_team predicted_team certainty correct decision risk_flags'.split())
    for i, r in enumerate(te): w.writerow([r['Complaint ID'], day(r), r['Product'], r['Issue'], r['Company'], RULES['teams'][T[y[i]]], RULES['teams'][T[pr[i]]], round(float(conf[i]), 3), int(ok[i]), 'Routed' if auto[i] else 'Person', ';'.join(k for k, _ in risk[i])])
print('secs', round(time.time() - t0))
