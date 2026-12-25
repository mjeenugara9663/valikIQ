"""Adds the Acts of Karnataka to data/. Run after tools/build_data.py, and again whenever the dataset changes. It replaces the Karnataka part and leaves the rest alone.
Usage: python3 tools/build_karnataka.py /path/to/open-laws/data/   (needs pandas and pyarrow)"""
import sys,re,json,zlib,base64,os
import pandas as pd
D=sys.argv[1].rstrip('/')+'/'
sys.argv=['x',D]
S=lambda v:'' if v is None or (isinstance(v,float) and v!=v) or str(v) in('nan','<NA>','None') else str(v)
z=lambda o:base64.b64encode(zlib.compress((o if isinstance(o,str) else json.dumps(o,ensure_ascii=False,separators=(',',':'))).encode(),9)).decode()
unz=lambda t:json.loads(zlib.decompress(base64.b64decode(t)))
SMALL={'of','and','the','to','in','for','on','by','or','from','with','a','an','at','as','its','their','into','than','other','any'}
def tc(t):
    t=re.sub(r'\s+',' ',t).strip(' .')
    out=[]
    for i,w in enumerate(t.split(' ')):
        L=[c for c in w if c.isalpha()]
        if len(L)>1 and all(c.isupper() for c in L):
            out.append(w.lower() if i and ''.join(L).lower() in SMALL else re.sub(r"[A-Z][A-Z’']*",lambda m:m[0][0]+m[0][1:].lower(),w))
        else: out.append(w)
    return ' '.join(out).replace('( ','(')
KN=re.compile(r'[\u0C80-\u0CFF\u200c\u200d]+')
JUNK=re.compile(r'(¨sÁUÀ|PÀ£ÁðlPÀ|gÁd¥ÀvÀæ|[\uE000-\uF8FF\uFFFD])')
def ratio(t): return sum(len(m) for m in KN.findall(t))/max(1,len(t))
def clean(t,gaz):
    if gaz:
        t=re.split(r'By Order and in the name of|ಸ\s*ೕ?ಯ\s*ವ\s*ವ',t)[0]
        # keep only runs of English: drop Kannada letters and the stray signs left between them
        t=KN.sub(' ',t); t=re.sub(r'(?:(?<=\s)[^\w\s]{1,3}(?=\s)\s*){2,}',' ',t)
    t=re.sub(r'(ನ)\1{1,}|\(ನ\)',' ',t); t=JUNK.sub(' ',t); return re.sub(r'[ \t]+',' ',t).strip()
head=lambda h:re.sub(r'\s+',' ',re.sub(r'\d+\s*\[(.*?)\]\s*\d*',r'\1',h)).strip(' .[]')
a=pd.read_parquet(D+'indian_state_acts.parquet'); a=a[(a.jurisdiction=='IN-KA')&(a.doc_type=='act')]
s=pd.read_parquet(D+'indian_state_act_sections/IN-KA.parquet').sort_values(['work_id','document_id','ordinal'])
g={k:x for k,x in s.groupby('work_id',sort=False)}
idx=unz(open('data/idx.b64').read()); supp=open('data/supp.b64').read()
W=[w for w in idx['W'] if not w[0].startswith('ka/')]; n0=max(w[10] for w in W)+1; CW=idx['CW'][:n0]; supp=supp[:CW[-1][0]+CW[-1][1]]; WH={k:v for k,v in idx['WH'].items() if not k.startswith('ka/')}
cur={};cn=0;off=len(supp);parts=[];skipped=[];later={}
def flush():
    global cur,cn,off
    if cur: b=z(cur); parts.append(b); CW.append([off,len(b)]); off+=len(b); cur={};cn=0
keep=set()
rowsof={}
for r in a.itertuples():
    k='ka/'+r.work_id.split('/act/')[1]; gaz=r.source=='state_gazette'; x=g.get(r.work_id)
    if x is None: skipped.append((r.title,'no text')); continue
    if x.document_id.nunique()>1: # two scans of one Act: keep the one with more sections in English
        x=max((d for _,d in x.groupby('document_id')),key=lambda d:(sum(ratio(S(t))<.05 for t in d.full_text),len(d)))
    if ratio(' '.join(map(S,x.full_text)))>.45 and not (x.structural_unit=='section').any(): skipped.append((r.title,'Kannada scan')); continue
    rows=[];seen=set()
    for y in x.itertuples():
        t=clean(S(y.full_text),gaz); unit=y.structural_unit; sl=S(y.slug) if unit=='section' else ('doc' if unit=='document' else 'pre')
        if len(t)<15 or sl in seen: continue
        seen.add(sl); hd=head(S(y.heading)); auto=0; n=S(y.section_number).rstrip('.') if unit=='section' else ''
        if gaz and unit=='preamble': t=t[t.upper().find('KARNATAKA ACT NO'):] if 'KARNATAKA ACT NO' in t.upper() else t; hd='Opening text'
        elif unit=='preamble': hd='Opening text and contents'
        elif unit=='document': hd='Full text (not split into sections)'
        elif not hd:
            hd=head(re.sub(r'^\W*\d+[A-Z]{0,3}\.\s*(\(1\)\s*)?','',t)[:90]); auto=1
        if unit!='section': auto=1 if unit=='document' else auto
        elif not auto: # the section number and heading are shown above the text, so take them off its start
            m=re.match(r'^\W{0,2}'+re.escape(n)+r'\.?\s*(.{3,260}?)[.\s]*[-—–―]+\s*',t)
            if m and head(m[1]).lower()[:40]==hd.lower()[:40]: t=t[m.end():]
        rows.append([sl,n or (sl.upper() if unit=='section' else ''),hd,t,auto])
    if not rows or (gaz and not any(q[1] for q in rows)): skipped.append((r.title,'no English sections')); continue
    keep.add(k); rowsof[k]=rows; cur[k]={'s':rows}; cn+=len(json.dumps(rows,ensure_ascii=False)); chunk=len(CW)
    W.append([k,tc(S(r.title)),int(r.act_year),S(r.act_number),S(r.enactment_date)[:10],'g' if gaz else 'k',S(r.source_url),S(r.pdf_url) or '=',S(r.mirror_url),len(rows),chunk])
    WH[k]='\n'.join(q[0]+'\t'+q[1]+'\t'+q[2].replace('\n',' ').replace('\t',' ')+('\t1' if q[4] else '') for q in rows)
    if cn>350000: flush()
flush(); supp+=''.join(parts)
# which sections does a later amending Act in this library change?
for k,rows in rowsof.items():
    y0=int(k.split('/')[1])
    for q in rows:
        m=re.match(r'(Amendment|Substitution|Omission|Insertion)\w*\s+of\s+(new\s+)?sections?\s+([\dA-Za-z,\-\s]+)',q[2],re.I)
        if not m or m[2]: continue
        p=re.search(r'(?:Karnataka|Mysore)\s+Act\s+(?:No\.?\s*)?(\d+)\s+of\s+(\d{4})',' '.join(z_[3] for z_ in rows[:4])+' '+q[3]) if 'amendment' in ' '.join(w[1] for w in W if w[0]==k).lower() else None
        if not p: continue
        pk=f'ka/{p[2]}/{p[1]}'
        if pk not in keep or pk==k: continue
        for sec in re.findall(r'\b(\d+)[\s-]*([A-Z]{0,2})\b',m[3]):
            sl=(sec[0]+('' if not sec[1] else sec[1])).lower(); own=[v for v in rowsof[pk] if v[0].replace('-','')==sl]
            if not own: continue
            if re.search(r'Act\s+'+re.escape(k.split('/')[2])+r'\s+of\s+'+str(y0),own[0][3]): continue # its own notes already mention this Act
            later.setdefault(pk+':'+own[0][0],[]).append(k+':'+q[0])
am=pd.read_parquet(D+'state_amendments.parquet'); am=am[am.state_jurisdiction=='IN-KA']; KS={}
for r in am.itertuples():
    t=re.sub(r'^Karnataka\s*\n','',S(r.amended_text) or S(r.raw_text)).strip()
    if t: KS.setdefault(f'{r.central_act_id}:{r.section_slug}',[]).append([S(r.state_act_reference),t])
idx.update(W=W,WH=WH,CW=CW,KL={k:sorted(set(v)) for k,v in later.items()},KS=KS)
open('data/idx.b64','w').write(z(idx)); open('data/supp.b64','w').write(supp)
print(len(keep),'Karnataka Acts,',sum(1 for v in rowsof.values() for q in v if q[1]),'sections,',len(skipped),'left out,',len(later),'sections changed by a later Act here,',sum(map(len,KS.values())),'Karnataka changes to central Acts')
print('supp',round(len(supp)/1e6,1),'MB, idx',round(os.path.getsize('data/idx.b64')/1e6,1),'MB'); print('left out:',[(t[:60],w) for t,w in skipped[:40]])
