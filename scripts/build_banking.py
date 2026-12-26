import zipfile,csv,io,re,sys,json,hashlib,collections,statistics
from multiprocessing import Pool
OUT=('Credit reporting','Debt collection','Debt or credit','Credit repair')
def load(p):
    z=zipfile.ZipFile(p); tot=txt=0; keep=[]; pc=collections.Counter()
    for r in csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]),'utf-8','replace')):
        tot+=1; t=(r['Consumer complaint narrative'] or '').strip()
        if not t: continue
        txt+=1; pc[r['Product']]+=1
        if not r['Product'].startswith(OUT): keep.append(r)
    return p[-20:],tot,txt,keep,pc
if __name__=='__main__':
    with Pool(3) as p: R=p.map(load,sys.argv[1:])
    C=collections.Counter; rows=[r for x in R for r in x[3]]
    for x in R: print(x[0],'rows',x[1],'with text',x[2],'banking with text',len(x[3]))
    print('all text by product',sum((x[4] for x in R),C()).most_common(12))
    seen=set(); u=[]
    for r in rows:
        k=hashlib.md5(re.sub(r'[^a-z]','',re.sub(r'x{2,}','',r['Consumer complaint narrative'].lower()))[:400].encode()).digest()
        if k not in seen: seen.add(k); u.append(r)
    ids={r['Complaint ID'] for r in u}; print('banking',len(rows),'after dedupe',len(u),'unique ids',len(ids))
    w=sorted(len(r['Consumer complaint narrative'].split()) for r in u); n=len(w)
    print('words p10,50,90,99,max',[w[int(n*q)] for q in (.1,.5,.9,.99)],w[-1],'under 15 words',sum(x<15 for x in w))
    print('PRODUCT',*C(r['Product'] for r in u).most_common(),sep='\n ')
    print('ISSUE',*C((r['Product'][:28],r['Issue']) for r in u).most_common(45),sep='\n ')
    print('distinct product+issue',len({(r['Product'],r['Issue']) for r in u}))
    print('TAGS',C(r['Tags'] for r in u)); print('RESPONSE',C(r['Company response to consumer'] for r in u).most_common(8))
    print('COMPANY',C(r['Company'] for r in u).most_common(12))
    for k,p in {'fraud/scam':r'fraud|scam|unauthori[sz]ed|stolen','legal threat':r'lawsuit|attorney|\bsue\b|legal action','discrimination':r'discriminat|racis','hardship':r'evict|homeless|can.t afford|medical|hardship','self-harm':r'suicid|kill myself|end my life','elder':r'elderly|senior citizen|my (mother|father|grandmother)'}.items(): print('keyword',k,sum(bool(re.search(p,r['Consumer complaint narrative'],re.I)) for r in u))
    with (__import__('os').makedirs('data', exist_ok=True), open('data/banking_complaints.jsonl','w',encoding='utf-8'))[1] as f:
        for r in u: f.write(json.dumps(r,ensure_ascii=False)+'\n')
