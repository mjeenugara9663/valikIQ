"""Reads each judgment and notes: the sections it names, its key paragraphs, its subject words. Nothing is written by hand and nothing is added."""
import re,json,gzip,base64,zlib,glob,os,sys,collections,math
import pandas as pd
D='/home/claude/sc/'; Q='/home/claude/valikiq/data/idx.b64'
I=json.loads(zlib.decompress(base64.b64decode(open(Q).read())))
SL={}
for h in ('H','WH'):
    for k,v in I[h].items(): SL[k]={l.split('\t')[0] for l in v.split('\n')}
nz=lambda t:re.sub(r'\s+',' ',re.sub(r"[^a-z0-9 ]",' ',t.lower().replace('’','').replace("'",'').replace('&',' and '))).strip()
AL={}; BASE=collections.defaultdict(set)
def add(a,i):
    if a and a not in AL: AL[a]=i
for q in ('A','W'):
    for x in I[q]:
        i,t,y=x[0],x[1],x[2]
        if q=='W' and re.search(r'amendment|repeal|validation|appropriation',t,re.I): continue
        s=re.sub(r'^the ','',nz(t)); add(s,i); b=re.sub(r' \d{4}$','',s)
        if len(b.split())>1: BASE[b].add(i)
        if b.startswith('indian '): BASE[b[7:]].add(i); add(s[7:],i)
CON=next(k for k in SL if k.startswith('c') and '226' in SL[k])
FIX={'A1860-45':'ipc|i p c|indian penal code|penal code|indian penal code 1860|penal code 1860|i p code','A1974-2':'crpc|cr p c|cr pc|crl p c|criminal procedure code|code of criminal procedure|criminal procedure code 1973|code of criminal procedure 1973|crl pc|cr p code','A1908-5':'cpc|c p c|code of civil procedure|civil procedure code|code of civil procedure 1908|civil procedure code 1908',CON:'constitution|constitution of india|constitution of india 1950|constitution 1950|indian constitution','A1872-1':'evidence act|indian evidence act|evidence act 1872|indian evidence act 1872','A2023-45':'bns|bharatiya nyaya sanhita|bharatiya nyaya sanhita 2023|b n s','A2023-46':'bnss|bharatiya nagarik suraksha sanhita|bharatiya nagarik suraksha sanhita 2023|b n s s','A2023-47':'bsa|bharatiya sakshya adhiniyam|bharatiya sakshya adhiniyam 2023'}
SOFT={'negotiable instruments act':['n i act','ni act'],'transfer of property act':['t p act','tp act'],'narcotic drugs and psychotropic substances act':['ndps act','n d p s act'],'protection of children from sexual offences act':['pocso act','pocso'],'prevention of corruption act':['p c act','pc act'],'industrial disputes act':['i d act','id act'],'securitisation and reconstruction of financial assets and enforcement of security interest act':['sarfaesi act','sarfaesi'],'insolvency and bankruptcy code':['ibc','i b c','insolvency code'],'prevention of money laundering act':['pmla','pml act'],'unlawful activities prevention act':['uapa','uap act','ua p act'],'hindu marriage act':['h m act','hma'],'protection of women from domestic violence act':['d v act','dv act','domestic violence act'],'motor vehicles act':['m v act','mv act'],'land acquisition act':['l a act','la act'],'income tax act':['i t act','it act'],'scheduled castes and the scheduled tribes prevention of atrocities act':['sc st act','sc and st act','atrocities act'],'arbitration and conciliation act':['a and c act'],'right to fair compensation and transparency in land acquisition rehabilitation and resettlement act':['2013 act'],'consumer protection act':[],'companies act':[],'specific relief act':['s r act'],'limitation act':[],'essential commodities act':['e c act']}
REN={'workmens compensation act':'A1923-8','workmen s compensation act':'A1923-8','employees compensation act':'A1923-8','land acquisition act':'A1894-1'}
for i,l in FIX.items():
    if i in SL:
        for a in l.split('|'): AL[a]=i; BASE.pop(a,None)
PREF={'motor vehicles act':'A1988-59','land acquisition act':None,'limitation act':'A1963-36','specific relief act':'A1963-47','arbitration act':None,'consumer protection act':None,'companies act':None}
SOFTB={s:b for b,l in SOFT.items() for s in l}
for a,i in REN.items():
    if i in SL:
        for z in ('',' 1923' if 'comp' in a else ' 1894'): AL[a+z]=i
WMAX=max(len(a.split()) for a in AL)
def resolve(words,ctx,back=False):
    """longest known Act name at the start (or, for back, at the end) of these words"""
    n=len(words)
    for k in range(min(n,WMAX),0,-1):
        s=' '.join(words[n-k:] if back else words[:k])
        if s in AL: return AL[s]
        b=SOFTB.get(s,s)
        if b in BASE or b!=s:
            c=BASE.get(b,set()); hit=c&ctx
            if len(c)==1: return next(iter(c))
            if len(hit)==1: return next(iter(hit))
            if PREF.get(b): return PREF[b]
            return None
    return None
NUM=r'\d{1,3}(?:[ -]?[A-Z]{1,2}(?![A-Za-z]))?(?:\s?\(\s?[0-9a-zA-Z]{1,5}\s?\))*'
SEP=r'\s*(?:,|;|&|\band\b|\bor\b|\bto\b|/|r/w\.?|read with|–|-)\s*(?:and\s+)?(?:(?:u/)?ss?\.|[Ss]ections?|[Aa]rts?\.|[Aa]rticles?|u/ss?\.?)?\s*'
LST=NUM+'(?:'+SEP+NUM+')*'
HEADS=r'(?:\b[Ss]ections?|\bSECTIONS?|\b[Ss]ecs?\.|\bu/ss?\.?|\b[Ss][Ss]?\.|\b[Aa]rticles?|\bARTICLES?|\b[Aa]rts?\.|\bu/[Aa]rts?\.?)'
RA=re.compile(HEADS+r'\s*('+LST+r')')
RB=re.compile(r'((?:[A-Z(][\w’\'(),&./-]*\s+(?:(?:of|and|the|for|in|to|from|on|or|by|with|&)\s+)*){1,16}?(?:Act|Code|Sanhita|Adhiniyam|India)\b(?:\s*\([^)]{1,30}\))?,?\s*(?:\(?\d{4}\)?)?)\s*(?:\([^)]{1,60}\)\s*)?[-–—:;,]+\s*(?:u/)?('+HEADS+r')\s*('+LST+')')
RY=re.compile(r'\b([A-Z][\w’\'(),&/-]*(?:\s+[\w’\'(),&/-]+){0,14}?\s+(?:Act|Code|Sanhita|Adhiniyam),?\s*\(?(\d{4})\)?)')
RO=re.compile(r'\b(?:Order|ORDER|O\.)\s*([IVXL]{1,7}|\d{1,2})[,\s]*(?:[Rr]ules?|Rr?\.|r\.|RULE)\s*(\d{1,3}[A-Z]?)')
ROM={'I':1,'V':5,'X':10,'L':50}
def roman(s):
    if s.isdigit(): return int(s)
    n=0
    for i,c in enumerate(s): n+=-ROM[c] if i+1<len(s) and ROM[s[i+1]]>ROM[c] else ROM[c]
    return n
def nums(l):
    out=[]; prev=None
    for m in re.finditer(r'(\d{1,3})(?:[ -]?([A-Z]{1,2})(?![A-Za-z]))?((?:\s?\(\s?[0-9a-zA-Z]{1,5}\s?\))*)',l):
        a=int(m[1]); gap=l[prev.end():m.start()] if prev else ''
        if prev and re.fullmatch(r'\s*(to|-|–)\s*',gap) and not m[2] and not prev[2] and 0<a-int(prev[1])<=12: out+=[str(x) for x in range(int(prev[1])+1,a)]
        out.append(m[1]+(m[2] or '').lower()); prev=m
    return out
HDR=re.compile(r'(S\.?\s?C\.?\s?R\.?|SUPREME COURT REPORTS|Digital Supreme Court Reports|\bv\.\s|\bversus\b)',re.I)
def lines(page,first):
    L=[l.rstrip() for l in page.split('\n')]; k=[i for i,l in enumerate(L) if l.strip()]
    if not first:
        for i in k[:4]:
            s=L[i].strip()
            if HDR.search(s) and len(s)<110 or re.fullmatch(r'[\d\s\[\]A-H.]{1,12}',s) or (s.isupper() and len(s)<90): L[i]=''
    body=[l for l in L if l.strip()]
    if not body: return []
    ind=sorted(len(l)-len(l.lstrip()) for l in body if len(l.strip())>30); left=ind[len(ind)//4] if ind else 0
    out=[]
    for l in L:
        if not l.strip(): out.append(''); continue
        m=re.match(r'^(\s*)([A-Ho8])(\s+)(?=\S)',l)
        if m and len(m[1])<max(left,1) and (len(m[1])+1+len(m[3])>=left-1): l=' '*len(m[0])+l[m.end():]
        l=re.sub(r'\s{3,}[A-Ho8]$','',l)
        if re.fullmatch(r'\s*[A-Ho8]\s*',l) or re.fullmatch(r'\s*\d{1,4}\s*',l): continue
        out.append(l)
    return out
BODY=re.compile(r'(Judgment\s*/\s*Order of the Supreme Court|^\s*(?:J\s?U\s?D\s?G\s?M\s?E\s?N\s?T|O\s?R\s?D\s?E\s?R)\s*$|The (?:J|j)udgments? (?:and Order )?of the Court (?:was|were) delivered|^\s*Judgment\s*$)',re.M)
def join(ls):
    t=''
    for l in ls:
        s=l.strip()
        if not s: continue
        if t.endswith('-') and s[:1].islower() and len(t)>1 and t[-2].isalpha(): t=t[:-1]+s
        else: t+=(' ' if t else '')+s
    return re.sub(r'\s+',' ',t)
def paras(pages,start):
    """numbered paragraphs of the judgment itself: number -> (pdf page, text)"""
    out=[]; cur=None; want=1
    for pi,ls in enumerate(pages):
        for li,l in enumerate(ls):
            if (pi,li)<start: continue
            m=re.match(r'^\s*(\d{1,3})\.\s+(?=["“‘(]?[A-Z])',l)
            if m and want<=int(m[1])<=want+2:
                if cur: out.append(cur)
                cur=[int(m[1]),pi+1,[l[m.end():]]]; want=int(m[1])+1
            elif cur is not None:
                if re.match(r'^\s*(Headnotes prepared by|\*|†|Result of the case)',l): out.append(cur); cur=None; want=999; continue
                cur[2].append(l)
    if cur: out.append(cur)
    return [(n,p,join(x)) for n,p,x in out]
def blocks(pages,start):
    """for judgments without numbered paragraphs: split at blank lines and indents"""
    out=[]; cur=[]; pg=None
    for pi,ls in enumerate(pages):
        w=[len(l)-len(l.lstrip()) for l in ls if len(l.strip())>40]; left=min(w) if w else 0
        for li,l in enumerate(ls):
            if (pi,li)<start: continue
            if not l.strip() or (len(l)-len(l.lstrip())>=left+4 and len(l.strip())>40 and cur):
                if cur and re.search(r'[.:;”"]\s*$',cur[-1]): out.append((0,pg,join(cur))); cur=[]
                if not l.strip(): continue
            if not cur: pg=pi+1
            cur.append(l)
    if cur: out.append((0,pg,join(cur)))
    return out
RES=re.compile(r'\b(we (?:are|hold|find|have no|therefore)|in our (?:considered )?(?:view|opinion)|it is (?:well )?settled|settled (?:law|position|principle)|the law is|we are of the)\b',re.I); ARG=re.compile(r'\b(learned (?:senior )?counsel|submitted|contended|contention|argued|prosecution case|according to the (?:appellant|respondent))\b',re.I)
KP=re.compile(r'\[\s*Paras?\.?\s*([\d,\s\-–&and.]+)\]',re.I)
def plist(s):
    o=[]
    for a,b in re.findall(r'(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?',s):
        o+=range(int(a),min(int(b),int(a)+6)+1) if b and int(b)>int(a) else [int(a)]
    return o
MARG=re.compile(r"(?<![A-Za-z’'])((?!(?:schedule|class|grade|group|category|part|list|annexure|exhibit|clause|type|block|wing|item|form|vitamin|hepatitis|plan|schedules|marked|table|point|letter)\b)[a-z’',;)-]+) [A-H](?: (?=[a-z(]))")
def cut(t,n=620):
    for _ in range(2): t=MARG.sub(r'\1 ',t)
    t=re.sub(r'\s+',' ',t).strip()
    if len(t)<=n: return t
    m=[x.end() for x in re.finditer(r'[.;:]\s',t[:n])]; m=[x for x in m if x>200]
    return t[:m[-1]].strip()+' …' if m else t[:t.rfind(' ',0,n)]+' …'
def case(pages):
    P=[lines(p,i==0) for i,p in enumerate(pages)]; flat='\n'.join('\n'.join(x) for x in P)
    start=(0,0); done=False
    for pi,ls in enumerate(P):
        for li,l in enumerate(ls):
            if BODY.search(l) and (pi,li)>(0,6): start=(pi,li+1); done=True; break
        if done: break
    head=join([l for pi,ls in enumerate(P) for li,l in enumerate(ls) if (pi,li)<start]) if done else ''
    body=join([l for pi,ls in enumerate(P) for li,l in enumerate(ls) if (pi,li)>=start])
    T=head+' \n '+body; ctx=set()
    for m in RY.finditer(T):
        w=nz(m[1]).split(); r=resolve(w,set(),back=True)
        if r: ctx.add(r)
    refs=collections.defaultdict(lambda:[0,0]); 
    def put(i,l,h):
        for n in set(nums(l)):
            if n in SL.get(i,()): refs[i+':'+n][0 if h else 1]+=1
    hl=len(head)
    for m in RB.finditer(head):
        i=resolve(nz(m[1]).split(),ctx,back=True)
        if i:
            # "Penal Code, 1860 - ss.307, 34 and s.3 of the X Act": the last number belongs to the X Act
            l=m[3]; rest=re.match(r'\s*(?:\([^)]{1,12}\)\s*)*(?:of|under)\s+(?:the\s+)?',head[m.end():m.end()+30])
            if rest:
                i2=resolve(nz(head[m.end()+rest.end():m.end()+rest.end()+130]).split()[:WMAX],ctx); hs=[q.start() for q in re.finditer(HEADS,l)]
                if i2 and i2!=i: l=l[:hs[-1]] if hs else ''
            put(i,l,True)
    for m in RA.finditer(T):
        rest=T[m.end():m.end()+150]
        if re.match(r'\s*(?:[–—:;.]|-\s)',rest): continue   # "ss.3 and 5 - Penal Code": the next Act is a new entry, not the owner of these numbers
        rest=re.sub(r'^\s*(?:,\s*)?(?:(?:Part|Explanation|proviso)\s+\S+\s+)?(?:of|under|in|from|to)?\s*(?:the\s+)?(?:said\s+)?','',rest)
        i=resolve(nz(rest).split()[:WMAX],ctx)
        if i: put(i,m[1],m.start()<hl)
    cpc='A1908-5'; civ=cpc in ctx or re.search(r'\bC\.?\s?P\.?\s?C\b|Civil Procedure',T)
    if civ:
        for m in RO.finditer(T):
            n=roman(m[1])
            if 1<=n<=51: refs['O:'+str(n)+'-'+m[2]][0 if m.start()<hl else 1]+=1
    kp=[]
    for m in KP.finditer(head):
        for n in plist(m[1]):
            if n not in kp: kp.append(n)
    ps=paras(P,start); by={}
    for n,p,t in ps: by.setdefault(n,(p,t))
    ex=[[n,by[n][0],cut(by[n][1])] for n in kp if n in by and len(by[n][1])>120][:4]; how=1 if ex else 0
    if not ex:
        c=ps if len(ps)>4 else blocks(P,start); top=[k.split(':')[1] for k,v in sorted(refs.items(),key=lambda x:-(x[1][0]*4+x[1][1]))[:3]]
        S=[]
        for j,(n,p,t) in enumerate(c):
            if not 180<len(t)<2600 or ARG.search(t[:260]) : continue
            s=2*len(RES.findall(t))+sum(1.5 for k in top if re.search(r'\b'+k+r'\b',t,re.I))+(j/len(c))
            if RES.search(t): S.append((s,j,n,p,t))
        ex=[[n,p,cut(t)] for s,j,n,p,t in sorted(sorted(S,reverse=True)[:3],key=lambda x:x[1])]; how=2 if ex else 0
    kw=re.search(r'List of Keywords\s+(.{5,1500}?)\s+(?:Case Arising From|Appearances|CIVIL|CRIMINAL|ORIGINAL)',head); no=re.search(r'\(((?:Civil|Criminal|Writ|Special|Transfer|Review|Contempt|Arbitration|Original|SLP|Crl|C\.A|Suo)[^()]{4,140}(?:\([^()]{1,20}\)[^()]{0,120})*)\)',T[:1500],re.I)
    hc=re.search(r'High\s+Court\s+(?:of\s+Judicature\s+)?(?:of|at|for)\s+(?:the\s+State\s+of\s+)?([A-Z][A-Za-z&]+(?:\s+(?:Pradesh|Bengal|Kashmir|Nadu|and|&)\s?[A-Z]?[a-z]*)*)',T)
    # the case came from the Karnataka High Court: the report's own line on where the appeal came from
    kar=bool(re.search(r'(?:From|from|against)\s+the\s+(?:[A-Za-z]+\s+){0,4}?(?:[Jj]udge?ments?|[Oo]rders?)\b.{0,260}?(?:High\s+Court\s+of\s+(?:Judicature\s+(?:of|at|for)\s+)?Karnataka|Karnataka\s+High\s+Court)',T[:hl+3500]))
    tok=collections.Counter(re.findall(r'[a-z]{4,}',(head+' '+body[:9000] if len(head)>1500 else head+' '+body[:30000]).lower()))
    bm=re.search(r'[\[(]\s*((?:DR\.\s*)?[A-Z][A-Za-z.’\'* ]{3,40}(?:(?:,| AND | and |&)[A-Za-z.’\'*, \-]{3,400}?)?),?\s*(?:C\.?\s?J\.?\s?I?\.?|J\.?\s?J\.?|J\.)\s*[\])]',T[:2600]); bench=re.sub(r'\s+',' ',bm[1]).strip(' ,') if bm else ''
    return {'b':bench,'r':{k:v for k,v in refs.items()},'x':ex,'h':how,'k':kw[1] if kw else '','no':no[1] if no else '','kar':kar,'t':tok,'np':len(pages),'n':len(T)}
if __name__=='__main__':
    from multiprocessing import Pool
    ys=sys.argv[1:] or [str(y) for y in range(2000,2027)]
    def _(): pass
    for y in ys:
        j=json.load(gzip.open(D+f'txt/{y}.json.gz','rt')); ks=list(j)
        with Pool(2) as p: R=p.map(case,[j[k] for k in ks],chunksize=20)
        os.makedirs(D+'out',exist_ok=True); json.dump({k[:-7]:r for k,r in zip(ks,R)},gzip.open(D+f'out/{y}.json.gz','wt',compresslevel=4),ensure_ascii=False)
        c=[len(r['r']) for r in R]; print(y,len(R),'with sections',sum(x>0 for x in c),'avg',round(sum(c)/len(c),1),'key paras',sum(r['h']==1 for r in R),'other paras',sum(r['h']==2 for r in R),'none',sum(r['h']==0 for r in R),'kar',sum(r['kar'] for r in R),flush=True)
