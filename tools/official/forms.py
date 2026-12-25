import re,json,subprocess
U='/mnt/user-data/uploads/'
def pagetext(f,p): return subprocess.run(['pdftotext','-layout','-f',str(p),'-l',str(p),U+f,'-'],capture_output=True,text=True).stdout.replace('ﬁ','fi').replace('ﬂ','fl').replace('\f','')
BAD=re.compile(r'THE GAZETTE\s+OF INDIA|EXTRAORDINARY|^\s*[_—–-]{4,}\s*$|\[Part II|Sec\. 1\]|SEC\. 1\]|^\s*\d{2,3}\s*$|_{20,}\s*\d*\s*(\[Part.*)?$')
L=[]
for p in range(190,250):
    for l in pagetext('GazetteBNSS2023.pdf',p).split('\n'):
        if BAD.search(l) and not re.search(r'\(',l) : L.append((p,'')); continue
        L.append((p,l.rstrip()))
F=[];cur=None
for p,l in L:
    m=re.search(r'FORM\s*No\.?\s*(\d+)',l)
    if m: cur={'n':int(m[1]),'p':p,'L':[]}; F.append(cur); continue
    if 'DIWAKAR SINGH' in l: break
    if cur is not None: cur['L'].append(l)
def dots(t): return re.sub(r'(?:[.…]\s?){5,}',lambda m:'…………'+(' ' if m[0].endswith(' ') else ''),t)
def reflow(lines):
    out=[];buf='';prev=None;ind0=None
    ne=[l for l in lines if l.strip()]; 
    if not ne: return []
    base=min(len(l)-len(l.lstrip()) for l in ne); W=max(len(l.strip()) for l in ne)
    right=max(len(l) for l in ne)
    def flush():
        nonlocal buf
        if buf.strip(): out.append(re.sub(r' +',' ',buf).strip()); 
        buf=''
    for l in lines:
        if not l.strip(): prev=prev if prev is None or isinstance(prev,tuple) else ('blank',prev); continue
        ind=len(l)-len(l.lstrip())-base; t=l.strip()
        gap=re.search(r'\S {12,}\S',t)
        if gap: flush(); out.append('\t'.join(x for x in re.split(r' {12,}',t))); prev=None; continue
        blank=isinstance(prev,tuple); pl=prev[1] if blank else prev; e=buf.strip()
        new=not e or ind>=4 or (blank and not re.search(r'[a-z,]$',e)) or (isinstance(pl,int) and pl<right*0.62 and (t[0].isupper() or t[0] in '.…[('))
        if new: flush()
        buf+=' '+t; prev=len(l)
    flush(); return out
R=[]
for f in F:
    ne=[i for i,l in enumerate(f['L']) if l.strip()]; t=[];see='';k=0
    for i in ne:
        s=f['L'][i].strip()
        if re.match(r'^[\[(]\s*See',s): see=re.sub(r'\s+',' ',s); k=i+1; break
        if s.isupper() or re.match(r"^[A-Z ,.'’()-]+$",s): t.append(s); k=i+1
        else: break
    body=[dots(x) for x in reflow(f['L'][k:])]
    R.append([f['n'],' '.join(t),see,body,f['p']])
print(len(R),[r[0] for r in R]==list(range(1,59)))
print([ (r[0],r[1][:40]) for r in R if not r[2] or not r[1]])
for n in (1,3,4,33): print('\n###',R[n-1][:3],R[n-1][4]); print('\n'.join(R[n-1][3])[:2600])
# word-for-word check against source text
N=lambda t:re.sub(r'[^a-z0-9]','',t.lower())
src=N('\n'.join(l for p,l in L)); a=N(''.join('formno'+str(r[0])+r[1]+r[2]+''.join(r[3]) for r in R)); print(len(src),len(a), a==src[src.index('formno1'):][:len(a)])
json.dump(R,open('forms.json','w'),ensure_ascii=False)
