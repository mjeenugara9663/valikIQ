import json,re,pymupdf,warnings,collections; warnings.filterwarnings('ignore')
rows=json.load(open('sched_rows.json'))
N=lambda t:re.sub(r'[^a-z0-9]','',t.lower())
d=pymupdf.open('/mnt/user-data/uploads/GazetteBNSS2023.pdf')
# column edges per gazette page from the 1..6 header row
cols=[[] for _ in range(6)]; edges=None
for p in range(158,190):
    pg=d[p-1]; W=pg.get_text('words'); hd=[w for w in W if w[4] in list('123456')]
    byy=collections.defaultdict(list)
    for w in hd: byy[round(w[3]/3)].append(w)
    h=next((v for v in byy.values() if [x[4] for x in sorted(v,key=lambda w:w[0])]==list('123456')),None)
    top=max(w[3] for w in h) if h else 0
    # vertical lines
    V=sorted({round(g['rect'].x0) for g in pg.get_drawings() if g['rect'].width<2 and g['rect'].height>20})
    xs=[(w[0]+w[2])/2 for w in sorted(h,key=lambda w:w[0])] if h else None
    # starts of words after big gaps: use clustering of left edges between header centres
    ed=[]
    for i in range(5):
        a,b=xs[i],xs[i+1]; best=None
        body=[w for w in W if w[1]>top and not re.match(r'^_+$',w[4]) and w[2]-w[0]<150]
        cnt={x:sum(1 for w in body if w[0]-1<x<w[2]+1) for x in range(int(a),int(b)+1)}
        m=min(cnt.values()); g=[]
        for x in sorted(cnt):
            if cnt[x]>m: continue
            if g and x==g[-1][-1]+1: g[-1].append(x)
            else: g.append([x])
        r=max(g,key=len); ed.append((r[0]+r[-1])/2)
    ed=[0]+ed+[999]
    for i in range(6):
        C=[w for w in W if w[1]>top and ed[i]<=(w[0]+w[2])/2<ed[i+1] and not re.match(r'^_+$',w[4])]
        C.sort(key=lambda w:(round(w[3]/2),w[0])); cols[i].append(' '.join(w[4] for w in C))
G=[N(' '.join(c)) for c in cols]
print([len(g) for g in G])
miss=[]
for r in rows:
    for i in range(1,6):
        t=N(r[i])
        if t and t not in G[i]: miss.append((r[0],r[6],i,r[i]))
print('cells',sum(1 for r in rows for i in range(1,6) if r[i]),'not found word for word',len(miss))
for m in miss: print(m[0],m[1],m[2],m[3][:230])
json.dump(cols,open('gazcols.json','w'),ensure_ascii=False)
