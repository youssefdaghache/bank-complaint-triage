"""Python answers for 400 real complaints, so the browser engine can be compared with them."""
import sys, json, random, numpy as np
from common import *
m = json.loads((ROOT / 'web/model.json').read_text(encoding='utf-8')); ix = {w: i for i, w in enumerate(m['vocab'])}; W = np.array(m['weights']) / 100; idf = np.array(m['idf']); B = np.array(m['bias'])
random.seed(11); out = []
for r in random.sample([r for r in load(sys.argv[1]) if r['Date received'][:10] >= '2026-07-01'], 400):
    c = {}
    for t in tokens(r['text']):
        if t in ix: c[ix[t]] = c.get(ix[t], 0) + 1
    i = np.array(list(c), int); v = (1 + np.log(np.array(list(c.values()), float))) * idf[i]; v = v / (np.linalg.norm(v) or 1); z = W[:, i] @ v + B; p = np.exp(z - z.max()); p /= p.sum()
    out.append(dict(text=r['text'], team=m['teams'][int(p.argmax())], p=float(p.max()), risks=[k for k, _ in find_risks(r['text'])]))
(ROOT / 'data').mkdir(exist_ok=True); (ROOT / 'data/parity.json').write_text(json.dumps(out), encoding='utf-8')
