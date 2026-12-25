import json,re,pymupdf,collections,warnings; warnings.filterwarnings('ignore')
raw=json.load(open('sched_raw.json')); rows=[]
for p,n,c in raw:
    if n==4: continue
    if n==7:
        print('7col',p,[x[:30] for x in c])
    if n==7: # one spare empty column
        e=[i for i,x in enumerate(c) if not x.strip()]
        c=[x for i,x in enumerate(c) if i!=(next((i for i in e if i not in(0,)),e[0]) if e else 6)]
    if c[0]=='Section' or c[:3]==['1','2','3']: continue
    c=[re.sub(r'\s+',' ',x).strip() for x in c]
    if not c[0] and rows and (not c[3] or not c[4] or not c[5]) :
        for i in range(1,6): rows[-1][i]=(rows[-1][i]+' '+c[i]).strip()
        continue
    rows.append(c+[p])
print(len(rows)); bad=[r for r in rows if not all(r[1:6])]; print('incomplete',len(bad)); 
for r in bad: print(r)
print(collections.Counter(re.sub(r'[- ]','',r[3]).lower() for r in rows).most_common(12)); print(collections.Counter(re.sub(r'[- ]','',r[4]).lower() for r in rows).most_common(12)); print(collections.Counter(r[5] for r in rows).most_common(30))
print([r[0] for r in rows if r[0]])
json.dump(rows,open('sched_rows.json','w'),ensure_ascii=False)
