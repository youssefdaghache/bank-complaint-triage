"""Print real June phrases behind each risk flag, to spot rules that fire wrongly."""
import sys, random, re, collections
from common import *
random.seed(3); rows = [r for r in load(sys.argv[1]) if '2026-06-01' <= r['Date received'][:10] < '2026-07-01']; hits = collections.defaultdict(list)
for r in rows:
    t = clean(r['text'])
    for k, q in find_risks(r['text']): i = t.find(q); hits[k].append((q, re.sub(r'\s+', ' ', t[max(0, i - 70):i + len(q) + 60])))
for k, v in hits.items():
    print(f'\n# {k}: {len(v)} of {len(rows)} ({len(v)/len(rows):.1%})', collections.Counter(q for q, _ in v).most_common(7))
    for q, c in random.sample(v, min(9, len(v))): print('  -', c)
h = {r['id'] for r in RULES['risks'] if r['human']}; print('\nsent to a person by flags', round(sum(any(k in h for k, _ in find_risks(r['text'])) for r in rows) / len(rows), 3))
