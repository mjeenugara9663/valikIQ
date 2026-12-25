import json,re,warnings; warnings.filterwarnings('ignore')
rows=json.load(open('sched_rows.json')); cols=json.load(open('gazcols.json'))
FIX={('223(b)',295):('If such disobedience causes danger to human life, health or safety, or causes or tends to cause a riot or affray.','Imprisonment for 1 year, or fine of 5,000 rupees, or both.'),
('244',300):('Claiming property without right, or practising deception touching any right to it, to prevent its being taken as a forfeiture, or in satisfaction of a fine under sentence, or in execution of a decree.','Imprisonment for 2 years, or fine, or both.'),
('272',309):('Malignantly doing any act known to be likely to spread infection of any disease dangerous to life.','Imprisonment for 2 years, or fine, or both.'),
('320',320):('Fraudulent removal or concealment of property, etc., to prevent distribution among creditors.','Imprisonment of not be less than 6 months but which may extend to 2 years, or fine, or both.'),
('323',321):('Fraudulent removal or concealment of property, of himself or any other person or assisting in the doing thereof, or dishonestly releasing any demand or claim to which he is entitled.','Imprisonment for 3 years, or fine, or both.')}
for r in rows:
    if (r[0],r[6]) in FIX: r[1],r[2]=FIX[(r[0],r[6])]
# original text by normalised position, with page
IDX=[]
for c in cols:
    s='';pos=[];full=''
    for k,t in enumerate(c):
        for ch in t+' ':
            if re.match('[a-z0-9]',ch.lower()): s+=ch.lower(); pos.append((len(full),158+k))
            full+=ch
    IDX.append((s,pos,full))
N=lambda t:re.sub(r'[^a-z0-9]','',t.lower())
at=[0]*6; bad=0; OUT=[]
for r in rows:
    o=[];pgs=[]
    for i in range(0,6):
        n=N(r[i]); s,pos,full=IDX[i]
        if not n: o.append(''); continue
        k=s.find(n,at[i])
        if k<0 or (i in(1,) and k-at[i]>400): print('!',i,r[0],r[6],r[i][:60],k,at[i]); bad+=1; o.append(re.sub(r'\s+',' ',r[i])); continue
        at[i]=k+len(n); a,b=pos[k][0],pos[k+len(n)-1][0]+1
        while b<len(full) and full[b] in '.:;—-)”\'"': b+=1
        while a>0 and full[a-1] in '(“"\'': a-=1
        t=full[a:b].strip(); t=re.sub(r'(?<=\w)- (?=\w)','-',t); t=re.sub(r'\s+',' ',t); o.append(t); pgs.append(pos[k][1])
    OUT.append(o+[min(pgs) if pgs else 0])
print('bad',bad,'rows',len(OUT)); 
lab=re.findall(r'\d+(?:\s*\(\w+\s*\))*',' '.join(cols[0])); L=[re.sub(r'\s','',x) for x in lab if not re.match(r'^(1[5-9]\d)$',x) or 1]; R=[re.sub(r'\s','',r[0]) for r in rows if r[0]]
import difflib
for op in difflib.SequenceMatcher(None,L,R,autojunk=False).get_opcodes():
    if op[0]!='equal': print(op[0],L[op[1]:op[2]],R[op[3]:op[4]])
json.dump(OUT,open('sched_final.json','w'),ensure_ascii=False)
for r in OUT[:2]+OUT[95:99]+[x for x in OUT if x[0].startswith('106')]+OUT[-2:]: print(r)
print([r for r in OUT if not all(r[1:6])]); print(max(len(r[1]) for r in OUT)); print({r[3] for r in OUT if len(r[3])<18},{r[4] for r in OUT if len(r[4])<16},sorted({r[5] for r in OUT}))
