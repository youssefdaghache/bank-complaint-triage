"""Print complaints for a blind risk review. Never prints what the rules found."""
import sys, json, random, re
from common import *
which = sys.argv[2]
if which == 'june':
    from make_label_set import LOOSE, june, practice
    random.seed(77); skip = {r['Complaint ID'] for r in practice}
    S = random.sample([r for r in june if r['Complaint ID'] not in skip and len(r['text'].split()) <= 260 and len(set(x.lower() for x in LOOSE.findall(r['text']))) >= 3], 45)
    S = [dict(id=r['Complaint ID'], text=r['text']) for r in S]
else:
    S = [x for x in json.loads((ROOT / 'label/set.js').read_text(encoding='utf-8')[12:-1]) if x['set'] == 'risk']
a, b = map(int, sys.argv[3].split('-'))
for i, r in enumerate(S[a:b], a): print(f"[{i}|{r['id']}]", re.sub(r'(X+[/ ]*)+', 'X ', re.sub(r'\s+', ' ', r['text'])), '\n')
