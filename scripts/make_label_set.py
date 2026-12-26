"""Pick the complaints to label by hand. The page never shows the system's answer."""
import sys, json, random, re
from common import *
random.seed(2026); rows = [r for r in load(sys.argv[1]) if r['team'] and 15 <= len(r['text'].split()) <= 450]
june = [r for r in rows if '2026-06-01' <= r['Date received'][:10] < '2026-07-01']; july = [r for r in rows if r['Date received'][:10] >= '2026-07-01']
practice, test = random.sample(june, 100), random.sample(july, 200); used = {r['Complaint ID'] for r in test}
# Looser words than the rules use, so the set can reveal cases the rules miss.
LOOSE = re.compile(r'unfair|treated|afraid|scared|threat|health|medical|sick|widow|passed|died|death|evict|foreclos|court|lawyer|attorney|race|religion|disab|veteran|age|children|food|rent|desperate|anxiety|stress|privacy|shared', re.I)
risk = random.sample([r for r in july if r['Complaint ID'] not in used and len(set(x.lower() for x in LOOSE.findall(r['text']))) >= 3], 60)
out = [dict(id=r['Complaint ID'], set=s, text=r['text']) for s, g in (('practice', practice), ('test', test), ('risk', risk)) for r in g]
head, tail = out[:100], out[100:]; random.shuffle(tail)
if __name__ == '__main__':
    (ROOT / 'label/set.js').write_text('const SET = ' + json.dumps(head + tail, ensure_ascii=False).replace('</', '<\\/') + ';', encoding='utf-8')
    print(len(out))
