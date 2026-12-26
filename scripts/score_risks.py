"""Compare risk rules with a blind review: python scripts/score_risks.py <complaints.jsonl> <review.json> [-v]"""
import sys, json
from common import *
J = json.load(open(sys.argv[2], encoding='utf-8'))['labels']; T = {r['Complaint ID']: r['text'] for r in load(sys.argv[1]) if r['Complaint ID'] in J}
F = {i: dict(find_risks(T[i])) for i in J}; MUST = {r['id'] for r in RULES['risks'] if r['human']}
s = [i for i in J if MUST & set(J[i])]; c = [i for i in s if MUST & set(F[i])]; n = [i for i in J if i not in s]; fa = [i for i in n if MUST & set(F[i])]
print(f'reviewed {len(J)} | serious {len(s)}, sent to a person {len(c)} | not serious {len(n)}, sent anyway {len(fa)}')
for r in RULES['risks']:
    y = {i for i in J if r['id'] in J[i]}; f = {i for i in J if r['id'] in F[i]}
    print(f"  {r['id']:15} caught {len(y & f)}/{len(y)}  extra {len(f - y)}", *(['missed', sorted(y - f), 'extra', [(i, F[i][r['id']]) for i in f - y]] if '-v' in sys.argv else []))
