import re,subprocess,pandas as pd,sys
U='/mnt/user-data/uploads/'; D='/home/claude/dl/openlaws/data/'
s=pd.read_parquet(D+'indian_central_act_sections.parquet')
W=lambda t:re.findall(r'[a-z0-9]+',t.lower().replace('ﬁ','fi').replace('ﬂ','fl').replace('\n',' '))
F={'A2023-45':('BNS2023.pdf',73),'A2023-46':('BNSS2023.pdf',46),'A2023-47':('BSA2023.pdf',26)}
for a,(f,p0) in F.items():
    if len(sys.argv)>1 and a[-2:] not in sys.argv[1:]: continue
    t=subprocess.run(['pdftotext','-raw','-f',str(p0),U+f,'-'],capture_output=True,text=True).stdout
    t='\n'.join(l for l in t.split('\n') if not re.search(r'^\s*\d+\s*$|Page \|?\s*\d|P a g e|HomePage',l))
    t=re.sub(r'(\w)-\n(\w)',r'\1\2',t); rw=W(t)
    aw=[];own=[]
    for r in s[s.act_id==a].itertuples():
        x=re.sub(r'\(\d+ of \d{4}\)','',r.full_text)
        w=[r.slug]+W(r.heading)+W(x); aw+=w; own+=[r.slug]*len(w)
    open('/tmp/a.txt','w').write('\n'.join(aw)+'\n'); open('/tmp/b.txt','w').write('\n'.join(rw)+'\n')
    o=subprocess.run(['diff','-d','/tmp/a.txt','/tmp/b.txt'],capture_output=True,text=True).stdout
    print('=====',a,len(aw),len(rw)); 
    H=re.split(r'(?m)^(?=\d+(?:,\d+)?[acd]\d)',o)
    for h in H:
        m=re.match(r'(\d+)(?:,(\d+))?([acd])(\d+)(?:,(\d+))?',h)
        if not m: continue
        A=' '.join(re.findall(r'(?m)^< (.*)$',h)); B=' '.join(re.findall(r'(?m)^> (.*)$',h))
        if A.replace(' ','')==B.replace(' ',''): continue
        sec=own[min(int(m[1])-1,len(own)-1)]
        if re.match(r'^(\d+ of \d{4}|\d{4} \d+ of) ?$',A+' ') and not B: continue
        print(sec,'| SITE:',A[:160],'| REF:',(B[:260]+(' …+%d words'%len(B.split()) if len(B)>260 else '')))
