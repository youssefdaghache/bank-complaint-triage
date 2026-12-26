"""Shared text handling. web/engine.js must behave the same; tests/parity checks that."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
RULES = json.loads((ROOT / 'web/rules.json').read_text(encoding='utf-8'))
TOKEN = re.compile(r"[a-z]+(?:'[a-z]+)?")

def clean(t):
    return t.lower().replace('\u2019', "'").replace('\u2018', "'")

def tokens(t):
    """Words and word pairs. Redactions (XXXX) and numbers are dropped."""
    w = TOKEN.findall(re.sub(r'x{2,}', ' ', clean(t)))
    return w + [a + ' ' + b for a, b in zip(w, w[1:])]

def team_label(product, issue, sub):
    """Team implied by the category the customer picked."""
    f = {'product': product, 'issue': issue, 'both': issue + ' | ' + sub}
    for team, field, pat in RULES['label_rules']:
        if re.search(pat, f[field]): return team

def find_risks(text):
    t = clean(text); out = []
    for r in RULES['risks']:
        hit = min((m for p in r['patterns'] if (m := re.search(p, t))), key=lambda m: m.start(), default=None)
        if hit: out.append((r['id'], hit.group(0)))
    return out

def load(path):
    rows = [json.loads(l) for l in open(path, encoding='utf-8')]
    for r in rows:
        r['text'] = r['Consumer complaint narrative']
        r['team'] = team_label(r['Product'], r['Issue'], r['Sub-issue'])
    return rows
