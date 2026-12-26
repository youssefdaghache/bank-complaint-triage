"""Compare hand labels with the system: python scripts/score_labels.py <complaints.jsonl> <labels.json> [practice|final]"""
import sys, json, collections, numpy as np
from common import *
want = sys.argv[3] if len(sys.argv) > 3 else 'practice'; m = json.loads((ROOT / 'web/model.json').read_text(encoding='utf-8')); ix = {w: i for i, w in enumerate(m['vocab'])}
W, idf, B = np.array(m['weights']) / 100, np.array(m['idf']), np.array(m['bias']); MUST = {r['id'] for r in RULES['risks'] if r['human']}
L = [x for x in json.load(open(sys.argv[2], encoding='utf-8')) if (x['set'] == 'practice') == (want == 'practice')]; ids = {x['id'] for x in L}
T = {r['Complaint ID']: r for r in load(sys.argv[1]) if r['Complaint ID'] in ids}
def desk(t):
    c = collections.Counter(ix[k] for k in tokens(t) if k in ix); i = np.array(list(c), int); v = (1 + np.log(np.array(list(c.values()), float))) * idf[i]; return m['teams'][int((W[:, i] @ (v / (np.linalg.norm(v) or 1)) + B).argmax())]
def ci(k, n):
    if not n: return 'no cases'
    p, z = k / n, 1.96; c = (p + z * z / 2 / n) / (1 + z * z / n); h = z * (p * (1 - p) / n + z * z / 4 / n / n) ** .5 / (1 + z * z / n); return f'{p:.1%} ({k} of {n}; likely range {c-h:.0%} to {c+h:.0%})'
rnd = [x for x in L if x['set'] != 'risk' and x['desk'] != 'unclear']
print('Labelled:', len(L)); print('Desk matches yours:', ci(sum(desk(T[x['id']]['text']) == x['desk'] for x in rnd), len(rnd))); print("Customer's category matches yours:", ci(sum(T[x['id']]['team'] == x['desk'] for x in rnd), len(rnd)))
found = {x['id']: {k for k, _ in find_risks(T[x['id']]['text'])} for x in L}; hi = [x for x in L if MUST & set(x['risks'])]
print('Serious cases sent to a person by the rules:', ci(sum(bool(MUST & found[x['id']]) for x in hi), len(hi)))
for r in RULES['risks']:
    y = [x for x in L if r['id'] in x['risks']]; f = [x for x in L if r['id'] in found[x['id']]]; b = sum(r['id'] in x['risks'] for x in f); print(f"  {r['name']}: caught {b} of {len(y)}; false alarms {len(f)-b}")
