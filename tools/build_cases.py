"""Packs the Supreme Court judgments of 2000 onwards into data/. Source: the open collection of Supreme Court Reports by Dattam Labs (CC BY 4.0), taken from the Court's eSCR site.
Needs the folder made by the download and reading steps: pq/ (the list of judgments) and out/ (what was read from each PDF).
Usage: python3 -I tools/build_cases.py /path/to/sc/"""
import json,gzip,glob,os,re,sys,math,zlib,base64,collections
import pandas as pd
D=sys.argv[1].rstrip('/')+'/'
z=lambda o:base64.b64encode(zlib.compress(json.dumps(o,ensure_ascii=False,separators=(',',':')).encode(),9)).decode()
I=json.loads(zlib.decompress(base64.b64decode(open('data/idx.b64').read())))
m=pd.concat([pd.read_parquet(f).assign(fy=int(os.path.basename(f)[:4])) for f in sorted(glob.glob(D+'pq/*'))],ignore_index=True); m=m[m.fy>=2000]
R={}; FY={}
for f in sorted(glob.glob(D+'out/*.json.gz')):
    y=int(os.path.basename(f)[:4]); j=json.load(gzip.open(f,'rt')); R.update(j); FY.update({k:y for k in j})
S=lambda v:'' if v is None or str(v) in('<NA>','nan','None') else re.sub(r'\s+',' ',str(v)).strip()
SMALL={'of','and','the','to','in','for','on','by','or','at','a','an','through','with','from','versus'}; KEEP={'LRS','LR','LTD','ORS','ANR','PVT','CBI','ED','SBI','LIC','ONGC','BSNL','NHAI','UPSC','SEBI','RBI','M/S','II','III','IV','CIT','NTPC','BEML','BHEL','HMT','NCT','DDA','MCD','CPIO','UCO','PNB','IFCI','ICICI','HDFC','DLF','NOIDA','GNIDA','BPL','ITC','MRF','L&T','ESI','EPF','CCE','DRI','NIA','NCB','KSRTC','BDA','KPSC','KIADB'}
def nm(t):
    t=re.sub(r'\s+[PR]1\s*:.*?(?=\s+versus\s|$)','',S(t),flags=re.I); t=re.sub(r'(?<=[A-Za-z])!(?=[A-Za-z])','I',t).replace('{','(').replace('}',')'); w=t.split(' '); up=sum(c.isupper() for c in t)>.6*max(1,sum(c.isalpha() for c in t)); o=[]
    for i,x in enumerate(w):
        k=re.sub(r'[^A-Z/&]','',x.upper()); l=x.lower()
        if l in('versus','vs.','vs','v.') and 0<i<len(w)-1: o.append('v.'); continue
        if not up: o.append(x); continue
        if k in('LTD','ORS','ANR','PVT','LRS','LR'): o.append(re.sub(r'[A-Za-z]+',lambda a:{'ltd':'Ltd','ors':'Ors','anr':'Anr','pvt':'Pvt','lrs':'LRs','lr':'LR'}.get(a[0].lower(),a[0]),x)); continue
        if k in KEEP or re.fullmatch(r"\(?(?:[A-Z]\.)+[A-Z]?\.?,?\)?",x.upper()) and '.' in x: o.append(x.upper()); continue
        if i and l.strip('.,()') in SMALL and o[-1]!='v.': o.append(l); continue
        o.append(re.sub(r"[a-z][a-z’']*",lambda a:a[0][0].upper()+a[0][1:],l))
    return ' '.join(o)
RES=[('allowed',r'^(appeals?\(?s?\)?|case) allowed|leave granted & allowed'),('dismissed',r'dismiss'),('partly allowed',r'partly'),('disposed of',r'dispos'),('sent to a larger bench',r'larger bench')]
def res(t):
    t=S(t).lower()
    for i,(n,p) in enumerate(RES):
        if re.search(p,t): return n
    return t
def bench(b,j):
    b=re.sub(r'\bCJI?\b\.?,?','',b.replace('*','')); l=[q.strip(' .,') for q in re.split(r',|\band\b|&',b,flags=re.I)]; l=[q for q in l if q]
    if not(1<=len(l)<=13) or not all(re.fullmatch(r"(?:Dr\.? )?[A-Za-z.’' \-]{4,45}",q,re.I) and len(re.findall('[A-Za-z]{3,}',q))>=1 for q in l): l=[]; b=''
    tt=lambda q:re.sub(r"[A-Za-z][a-z’']*|[A-Z]+",lambda a:a[0].capitalize(),q.lower() if q.isupper() else q); tt=lambda q:' '.join(re.sub(r'(^|[.\-’\'])([a-z])',lambda a:a[1]+a[2].upper(),w.lower()) for w in q.split())
    return [', '.join(map(tt,l)),1] if l else [', '.join(tt(q.strip()) for q in j.split(',')) if j else '',0]
# words that read cleanly in many judgments. A paragraph with too many others was misread by the scan and is not shown
df=collections.Counter()
for r in R.values(): df.update(r['t'].keys())
GOOD={w for w,c in df.items() if c>=12}
def clean(t):
    if re.search(r'[~^|{}\\<>•■]|[a-z][A-Z][a-z]|\b[a-z]*\d[a-z]+\d*\b(?<!st)(?<!nd)(?<!rd)(?<!th)',t): return False
    w=re.findall(r'[a-z]{4,}',t.lower()); return bool(w) and sum(x not in GOOD for x in w)/len(w)<.05
STOP=set('that this with have been from were which such their under there they these those other also said would shall being made upon only when where what after before into than then them your ours same more some very could should does because about against between both each every here himself herself itself while without within thus hence however therefore whether court courts high supreme judgment judgments order orders appeal appeals appellant appellants respondent respondents learned counsel section sections article case cases held state india indian versus para paras page reports report digital date dated year years time matter petition petitioner petitioners filed passed present question view facts fact law laws provision provisions clause rule rules given read regard respect concerned accordingly aside allowed dismissed dismissing allowing bench justice jurisdiction civil criminal number nos first second third number having done must will well further issue consideration headnotes list keywords appearances advs advocates author arising relied referred cited reference case-law following certain stated thereof therein thereafter hereinafter aforesaid instant although since until again over even made make makes taken take taking came come found find party parties person persons code constitution penal procedure period january february march april june july august september october november december counsel senior'.split())
def st(w):
    for a,b in (('ies','y'),('ing',''),('ed',''),('es','e'),('s','')):
        if w.endswith(a) and len(w)-len(a)>=4 and not w.endswith('ss'): return w[:-len(a)]+b
    return w
IDS=[]; ACTN={}
def an(i):
    if i not in ACTN: ACTN[i]=len(IDS); IDS.append(i)
    return ACTN[i]
CR={'A1860-45','A1974-2','A2023-45','A2023-46','A1985-61','A2012-32','A1988-49','A1959-54','A1967-37','A2002-15'}
FAM={'A1955-25','A1956-30','A1890-8','A1956-78','A1956-32','A1954-43','A2005-43','A1961-28','A1984-66','A1939-8','A1986-25','A1893-4','A1869-4','A1925-39'}
PRO={'A1882-4','A1963-47','A1908-16','A1882-5','A2013-30','ka/1962/10','ka/2001/34','ka/1979/2','act/1894/1','A1893-4'}
BIZ={'A1881-26','A1872-9','A1956-1','A2013-18','A2016-31','A2002-54','A1996-26','A1932-9','A1949-10','A1993-51','A2002-12','A1992-15','A1930-3','A1940-10'}
WRK={'A1947-14','A1970-37','A1948-63','A1972-39','A1952-19','A1948-34','A1926-16','A1946-20','A1936-4','A1948-11'}
TAX={'A1961-43','A1944-1','A1962-52','A1956-74','A2017-12','A1957-27','A1986-5','A1975-51'}
ACC={'A1988-59','A1923-8','A1939-4'}
def area(r,no,name):
    a={k.split(':')[0] for k in r['r']}; t=r['t']; o=set(); g=lambda *w:sum(t.get(x,0) for x in w); n=no.lower()
    if re.search(r'criminal|crl',n) or a&CR-{'A2002-15'} and not re.search(r'civil',n): o.add('c')
    if a&FAM or 'A1974-2:125' in r['r'] or 'A1860-45:498a' in r['r'] or g('divorce','matrimonial','coparcener','coparcenary','matrimony')>1 or (g('partition')>2 and g('joint','ancestral','hindu')>2) or g('custody')>3 and g('child','minor')>4: o.add('f')
    if a&PRO or g('tenant','tenancy','landlord','evict','eviction','mortgage','easement','possession')>5 or g('acquisition')>4 and g('land')>4: o.add('p')
    if a&BIZ or g('arbitrator','arbitration','cheque','insolvency','company')>6: o.add('b')
    if a&WRK or g('seniority','promotion','recruitment','pension','workman','workmen','disciplinary','reinstatement','retirement')>5: o.add('w')
    if a&TAX or g('assessee','excise','assessment','customs','tax')>6: o.add('t')
    if a&ACC and g('accident','vehicle','insurance','insurer','compensation')>4: o.add('a')
    return ''.join(sorted(o))
m['d']=pd.to_datetime(m.decision_date,format='%d-%m-%Y',errors='coerce'); m=m.dropna(subset=['d']).drop_duplicates('path').sort_values('d',ascending=False)
CASES=[]; DET=[]; TERM=collections.defaultdict(list); TERMW=collections.defaultdict(list); N=len(R); used=0; noread=0; SEC=collections.defaultdict(lambda:collections.defaultdict(int)); drop=0
gen={w for w,c in df.items() if c>.35*N}
sdf=collections.Counter()
for r in R.values(): sdf.update({st(w) for w in r['t'] if w in GOOD and w not in STOP and w not in gen})
for x in m.itertuples():
    r=R.get(x.path)
    if r is None: noread+=1; continue
    i=len(CASES); refs=sorted(r['r'].items(),key=lambda q:-(q[1][0]*5+q[1][1]))
    enc=[]; last=None
    by=collections.OrderedDict()
    for k,(h,b) in refs:
        a,s=k.split(':'); by.setdefault(a,[]).append(('*' if h else '')+s); SEC[a][s]+=1
    enc=';'.join(str(an(a))+':'+','.join(v) for a,v in by.items())
    name=nm(x.title); ex=[]
    for n,p,t in r['x']:
        if clean(t): ex.append([n,p,t])
        else: drop+=1
    CASES.append([name,S(x.citation).replace('[','').replace(']','').replace('S.C.R.','SCR').replace('SUPP.','Supp.'),S(x.case_id).replace(' INSC ','/'),x.d.strftime('%Y%m%d'),res(x.disposal_nature),area(r,r['no'],name)+('K' if r['kar'] else ''),enc,x.path+('' if x.path.lstrip('S_').startswith(str(FY[x.path])) else '|'+str(FY[x.path]))])
    DET.append([bench(r['b'],S(x.judge)),S(r['no']),r['k'][:700],r['h'] if ex else 0,ex,r['np']])
    c=collections.Counter()
    for w,k in r['t'].items():
        if w in GOOD and w not in STOP and w not in gen: c[st(w)]+=k
    top=sorted(c,key=lambda w:-(1+math.log(c[w]))*math.log(N/(1+sdf[w])))[:48]
    kw={st(w) for w in re.findall(r'[a-z]{4,}',r['k'].lower()) if w not in STOP}
    for j,w in enumerate(top+[w for w in kw if w not in top and sdf[w]]): (TERM if j<16 or w in kw else TERMW)[w].append(i)
def enc(l):
    o=[];p=0
    for v in l: o.append(v-p); p=v
    return ','.join(map(lambda n:str(n) if n<10 else base36(n),o))
def base36(n):
    s=''
    while n: n,q=divmod(n,36); s='0123456789abcdefghijklmnopqrstuvwxyz'[q]+s
    return s or '0'
enc36=lambda l:','.join(base36(b-a) for a,b in zip([0]+l,l))
terms={w:[enc36(TERM.get(w,[])),enc36(TERMW.get(w,[]))] for w in set(TERM)|set(TERMW) if len(TERM.get(w,[]))+len(TERMW.get(w,[]))>=2}
open('data/cases.b64','w').write(z({'a':IDS,'c':CASES})); open('data/caseterms.b64','w').write(z(terms)); open('data/casesecs.b64','w').write(z({a:dict(v) for a,v in SEC.items()}|{'n':len(CASES),'ka':sum('K' in c[5] for c in CASES),'last':CASES[0][3]}))
for f in glob.glob('data/casetext-*.b64'): os.remove(f)
B=200
for i in range(0,len(DET),B): open(f'data/casetext-{i//B}.b64','w').write(z(DET[i:i+B]))
sz=lambda k:round(sum(os.path.getsize(f) for f in glob.glob(f'data/{k}'))*.75/1e6,2)
print(len(CASES),'judgments. not read:',noread,'| list',sz('cases.b64'),'MB | words',sz('caseterms.b64'),'MB',len(terms),'| counts',sz('casesecs.b64'),'| texts',sz('casetext-*.b64'),'MB | paragraphs left out as misread',drop,'| with paragraphs',sum(bool(d[4]) for d in DET))
print(collections.Counter(a for c in CASES for a in c[5])); print(collections.Counter(c[4] for c in CASES).most_common(8))
for c in CASES[:3]+CASES[9000:9003]+CASES[-3:]: print(c)
