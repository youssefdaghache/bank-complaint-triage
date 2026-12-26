"""Practice data only (May to June). Never reads July."""
import sys, numpy as np, collections, re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.svm import LinearSVC
from sklearn.metrics import confusion_matrix
from scipy.sparse import hstack
from common import *
mode = sys.argv[2]
rows = [r for r in load(sys.argv[1]) if r['team'] and r['Date received'][:10] < '2026-07-01']
tr = [r for r in rows if r['Date received'][:10] < '2026-06-16']; va = rows and [r for r in rows if r['Date received'][:10] >= '2026-06-16']
def feats(an, **k):
    v = TfidfVectorizer(analyzer=an, min_df=k.pop('min_df', 5), max_df=.6, sublinear_tf=True, dtype=np.float32, **k); return v.fit_transform([r['text'] for r in tr]), v.transform([r['text'] for r in va])
A, B = feats(tokens)
def run(name, key, A=A, B=B, C=1, show=False):
    y, z = [key(r) for r in tr], [key(r) for r in va]; m = LogisticRegression(alpha=1 / C, max_iter=300).fit(A, y); p = m.predict(B); pr = m.predict_proba(B); z = np.array(z)
    o = np.sort(-pr, 1); c = -o[:, 0]; ok = p == z; best = max(((c >= t).mean() for t in np.arange(.3, 1, .01) if (c >= t).any() and ok[c >= t].mean() >= .9), default=0)
    print(name, 'acc', round(ok.mean(), 4), 'top2', round(np.mean([z[i] in m.classes_[np.argsort(-pr[i])[:2]] for i in range(len(z))]), 4), 'share routed at 90%', round(best, 3), flush=True)
    if show:
        print(m.classes_); print(confusion_matrix(z, p, labels=m.classes_))
        for (a, b), n in collections.Counter((a, b) for a, b in zip(z, p) if a != b).most_common(6):
            i = [i for i in range(len(z)) if z[i] == a and p[i] == b][:3]; print('\n##', a, 'called', b, n)
            for j in i: print('  -', va[j]['Issue'], '/', va[j]['Sub-issue'], '::', re.sub(r'\s+', ' ', va[j]['text'])[:260])
if mode == 'confusion': run('team', lambda r: r['team'], show=True)
if mode == 'product': run('product', lambda r: r['Product']); run('product group', lambda r: {'Mo': 'loan', 'Ve': 'loan', 'Pa': 'loan', 'St': 'loan'}.get(r['Product'][:2], r['Product']))
if mode == 'chars':
    from sklearn.feature_extraction.text import TfidfVectorizer as V
    v = V(analyzer='char_wb', ngram_range=(3, 5), min_df=10, max_features=150000, sublinear_tf=True, dtype=np.float32); a = v.fit_transform([clean(r['text'])[:2500] for r in tr]); b = v.transform([clean(r['text'])[:2500] for r in va]); run('words+chars', lambda r: r['team'], hstack([A, a]).tocsr(), hstack([B, b]).tocsr())
if mode == 'half': run('C .5', lambda r: r['team'], C=.5); run('C 2', lambda r: r['team'], C=2)
