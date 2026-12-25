"""Packs the law text into data/. Usage: python3 tools/build_data.py /path/to/open-laws/data/   (needs pandas and pyarrow)"""
import sys
import pandas as pd, json, zlib, base64, re, os
D=sys.argv[1].rstrip('/')+'/'
rd=lambda f:pd.read_parquet(D+f+'.parquet')
def z(o):
    b=(o if isinstance(o,str) else json.dumps(o,ensure_ascii=False,separators=(',',':'))).encode()
    return base64.b64encode(zlib.compress(b,9)).decode()
S=lambda v:'' if v is None or (isinstance(v,float) and v!=v) or str(v)=='nan' else str(v)
from datetime import datetime
def pd_(x):
    x=S(x).strip().rstrip('.,'); x=re.sub(r'(\d+)\s*(st|nd|rd|th)\b',r'\1',x); x=re.sub(r'[\[\]\s,.]+',' ',x).strip()
    for f in('%d %B %Y','%Y-%m-%d','%B %d %Y','%d %b %Y'):
        try: return datetime.strptime(x,f).strftime('%Y-%m-%d')
        except Exception: pass
    return ''
SMALL={'of','and','the','to','in','for','on','by','or','from','with','a','an','at','as','its','their','into','than','other','any'}
def tc(t):
    t=re.sub(r'\s+',' ',t).strip()
    L=[c for c in t if c.isalpha()]
    if sum(c.isupper() for c in L)<.8*len(L): return t
    t=t.upper()
    out=[]
    for i,w in enumerate(t.split(' ')):
        def cap(m): x=m.group(0); return x[0]+x[1:].lower()
        core=re.sub(r"[^A-Z]","",w)
        if i and core.lower() in SMALL and not w.startswith('('): out.append(w.lower()); continue
        v=re.sub(r"[A-Z][A-Z’']*",cap,w)
        out.append(v)
    s=' '.join(out)
    s=re.sub(r'\b(Ii|Iii|Iv)\b',lambda m:m.group(0).upper(),s)
    return re.sub(r'\((\w)',lambda m:'('+m.group(1).upper(),s)
a=rd('indian_central_acts'); s=rd('indian_central_act_sections'); f=rd('central_act_footnotes')
f['section_slug']=f.section_slug.map(S)
fg={k:g for k,g in f.groupby('act_id')}; sg={k:g for k,g in s.groupby('act_id',sort=False)}
blob=[];off=0;A=[];H={};CH=[];cur={};cn=0
def flush():
    global off,cur,cn
    if cur: b=z(cur); blob.append(b); CH.append([off,len(b)]); off+=len(b); cur={}; cn=0
def add(k,o):
    global cn
    cur[k]=o; i=len(CH); cn+=len(json.dumps(o,ensure_ascii=False))
    if cn>350000: flush()
    return (i,)
for r in a.itertuples():
    g=sg[r.act_id]; ch=[];ci={};rows=[]
    for x in g.itertuples():
        c=(S(x.chapter_id)+' '+S(x.chapter_name)).strip()
        if c not in ci: ci[c]=len(ch); ch.append(c)
        n=x.section_number.replace('Section ','').rstrip('.')
        rows.append([x.slug,n,S(x.heading),S(x.full_text),ci[c]])
    F={}
    if r.act_id in fg:
        for x in fg[r.act_id].itertuples(): F.setdefault(x.section_slug,[]).append(S(x.raw_text))
    o=add(r.act_id,{'c':ch,'s':rows,'f':F})
    A.append([r.act_id,tc(r.title),int(r.act_id[1:5]),r.act_id.split('-')[1],pd_(r.enactment_date),1 if r.is_repealed else 0,len(rows),*o])
    H[r.act_id]='\n'.join(x[0]+'\t'+x[1]+'\t'+x[2].replace('\n',' ') for x in rows)
flush(); acts=''.join(blob); CA=CH; blob=[];off=0;CH=[]
w=rd('indian_central_acts_supplement'); ws=rd('indian_central_act_supplement_sections'); wg={k:g for k,g in ws.groupby('work_id',sort=False)}
def clean(t,const):
    if const:
        t=t.replace('\uf02a','*'); t=re.sub(r'\s*\b(In di|aC od e|aC od|od e)\b\s*',' ',t)
    return t
W=[];WH={}
srcs={'egazette':'e','prs':'p','india_code_mirror':'i','constitution':'c'}
for r in w.itertuples():
    k=r.work_id.replace('in-central/',''); g=wg.get(r.work_id); rows=[]; const='constitution' in k
    if g is not None:
        seen={}
        for i,x in enumerate(g.itertuples()):
            t=clean(S(x.full_text),const); sl=S(x.slug); unit=x.structural_unit
            if unit!='section': sl='doc' if unit=='document' else 'pre'
            hd=S(x.heading); auto=0
            if not hd:
                hd=re.sub(r'^\s*\d+[A-Z]{0,3}\.\s*(\(1\)\s*)?','',t)[:90].strip(); auto=1
                if unit=='preamble': hd='Opening text and contents'
                if unit=='document': hd='Full text (not split into sections)'
            n=S(x.section_number).replace('Section ','').rstrip('.') if unit=='section' else ''
            if unit=='section' and not n: n=sl.upper()
            rows.append([sl,n,hd,t,auto])
    o=add(k,{'s':rows})
    W.append([k,tc(S(r.title)).rstrip('.'),int(r.act_year),S(r.act_number),S(r.enactment_date)[:10],srcs[r.source],S(r.source_url),S(r.pdf_url) if S(r.pdf_url)!=S(r.source_url) else '=',S(r.mirror_url),len(rows),*o])
    WH[k]='\n'.join(x[0]+'\t'+x[1]+'\t'+x[2].replace('\n',' ')+('\t1' if x[4] else '') for x in rows)
flush(); supp=''.join(blob)
m=rd('criminal_law_mappings'); M=[]
for r in m.itertuples():
    cl=lambda v:S(v).replace('Section ','').rstrip('.')
    M.append([r.old_act_id if S(r.old_section) else '',cl(r.old_section),r.new_act_id if S(r.new_section) else '',cl(r.new_section),r.mapping_type,r.applies_by])
j=[[r.act_id,S(r.provision_path),r.case_name,S(r.reported_citation),str(r.decision_date)[:10],r.effect,r.scope_note,r.source_url] for r in rd('judicial_events').itertuples()]
idx=z({'CA':CA,'CW':CH,'A':A,'H':H,'W':W,'WH':WH,'M':M,'J':j})
# catalogues
t=lambda v:S(v).replace('\t',' ').replace('\n',' ')
FIX={'WestBengal':'West Bengal','JammuandKashmir':'Jammu and Kashmir','Pondicherry':'Puducherry'}
d=rd('indian_state_acts'); L=[]
for r in d.itertuples():
    u=S(r.source_url); h=re.match(r'https://www\.indiacode\.nic\.in/handle/123456789/(\d+)$',u)
    if h: mir=re.search(r'([0-9a-f]{64})\.pdf$',S(r.mirror_url)); src='h'+h.group(1); pdf=mir.group(1) if mir else ''; assert not S(r.mirror_url) or r.mirror_url==f'https://archive.org/download/india-central-state-acts/pdfs-{pdf[:2]}.zip/{pdf}.pdf'
    else: src=u; pdf=S(r.pdf_url)
    L.append('\t'.join([FIX.get(r.location,r.location),S(r.act_year),t(r.act_number),t(r.title),src,pdf]))
state=z('\n'.join(L))
d=rd('subordinate_legislation').sort_values(['parent_title','category','issued_date'],na_position='last'); L=[];pp={};PT=[]
for r in d.itertuples():
    p=t(r.parent_title)
    if p not in pp: pp[p]=len(PT); PT.append(p)
    assert r.pdf_url.startswith('https://www.indiacode.nic.in/ViewFileUploaded?path='),r.pdf_url
    sha=r.source_sha256; assert r.mirror_url==f'https://archive.org/download/india-central-state-acts/pdfs-{sha[:2]}.zip/{sha}.pdf'
    L.append('\t'.join([str(pp[p]),r.category,S(r.issued_date)[:10],t(r.title),r.pdf_url[51:],sha]))
sub=z('\n'.join(PT)+'\n\n'+'\n'.join(L))
d=rd('regulator_instruments').sort_values('gazette_date',ascending=False); L=[]
for r in d.itertuples(): L.append('\t'.join([t(r.regulator_name),S(r.gazette_date)[:10],t(r.instrument_type),t(r.title) or t(r.subject),t(r.source_url),t(r.pdf_url)]))
reg=z('\n'.join(L))
os.makedirs('data',exist_ok=True)
for k,v in dict(idx=idx,acts=acts,supp=supp,state=state,sub=sub,reg=reg).items(): open(f'data/{k}.b64','w').write(v); print(k,round(len(v)/1e6,2),'MB')
print(len(A),len(W),len(M),len(j)); print([x[1] for x in A[::97]]); print([x[1] for x in W[::120]])
