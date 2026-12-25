import json,re,sys,difflib,base64,zlib
sys.argv=['x']
from mp3 import *
W=lambda t:' '.join(re.findall('[a-z0-9]+',t.lower()))
sim=lambda a,b:difflib.SequenceMatcher(None,W(a),W(b)).ratio()
OUT=[];low=[]
OFF={'A2023-45':'833ce2a7','A2023-46':'9d3e91a6','A2023-47':'629322af'}
for o,n in PAIR:
    P=pairs(n); rows=[]
    keep=lambda i:i and i[1] not in('DEL','NEW')
    for p,l,q in P:
        L=keep(l) and norm(n,l[1]); Q=keep(q) and norm(o,q[1])
        if L and Q: rows.append([o,Q,q[2],n,L,re.sub(r',\d+','',l[2]),'m',p])
        elif Q: rows.append([o,Q,q[2],n,'','', 'd',p]) if l and l[1]=='DEL' else print('orphan old',n,p,l,q)
        elif L and q and q[1]=='NEW': rows.append([o,'','',n,L,l[2],'n',p])
        elif L and not any(r[4]==L for r in rows) and not any(x[1] and x[1][1]==l[1] and x[2] for x in P): print('orphan new',n,p,l,q)
        # headings in the table against the headings in the law text
        for a,s,i in ((n,L,l),(o,Q,q)):
            if s and len(i[3])>14 and not i[2]:
                r=sim(i[3],SL[a][s]); 
                if r<.72 and W(SL[a][s])[:18] not in W(i[3]): low.append((round(r,2),a,s,i[3][:60],SL[a][s][:60]))
    OUT+=rows
    hn={r[4] for r in rows if r[4]}; ho={r[1] for r in rows if r[1]}
    print(n,len(rows),{k:sum(r[6]==k for r in rows) for k in 'mdn'},'new missing',[x for x in SL[n] if x not in hn],'old missing',[x for x in SL[o] if x not in ho])
print(len(OUT)); 
for x in sorted(low): print(x)
json.dump(OUT,open('maprows.json','w'),ensure_ascii=False)
idx=json.loads(zlib.decompress(base64.b64decode(open('/home/claude/valikiq/data/idx.b64').read()))); M=idx['M']; print('existing',len(M),M[0])
EX=[['A1860-45','498A','A2023-45','86'],['A1860-45','511','A2023-45','62'],['A1860-45','120B','A2023-45','61(2)'],['A1860-45','366B','A2023-45','141'],['A1974-2','31','A2023-46','25'],['A1974-2','91','A2023-46','94'],['A1974-2','41A','A2023-46','35']]
T={}
for r in OUT:
    if r[1] and r[4]: T.setdefault((r[0],r[1]),[]).append(r[4]+r[5])
dif=0
for r in [x for x in M+EX if x[1] and x[3]]:
    base=lambda x:re.match(r'\d+[-A-Za-z]*',str(x))[0]
    a=norm(r[0],base(r[1])); t=T.get((r[0],a),[]); 
    if not any(base(x)==base(norm(r[2],base(r[3])) or r[3]) for x in t): dif+=1; print('DIFF',r[:5],'table says',t)
print('differences',dif)
