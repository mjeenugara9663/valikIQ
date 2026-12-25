import pymupdf,json,warnings; warnings.filterwarnings('ignore')
U='/mnt/user-data/uploads/'
CF=[('A2023-45','BNS2023.pdf',20,72),('A2023-46','BNSS2023.pdf',20,45),('A2023-47','BSA2023.pdf',9,25)]
def lines(W):
    W=sorted(W,key=lambda w:(w[3],w[0])); L=[]
    for w in W:
        if L and abs(w[3]-L[-1][0])<=4: L[-1][1].append(w)
        else: L.append([w[3],[w]])
    return [(l[0],' '.join(w[4] for w in sorted(l[1],key=lambda w:w[0]))) for l in L]
for n,f,a,b in CF:
    d=pymupdf.open(U+f); out=[]
    for p in range(a,b+2):
        pg=d[p-1]; V=[];H=[]
        for g in pg.get_drawings():
            r=g['rect']
            if r.width<2 and r.height>6: V.append(round(r.x0))
            if r.height<2 and r.width>60: H.append((round(r.y0,1),r.x0,r.x1))
            if r.width>60 and r.height>6 and g.get('type')=='s': H+= [(r.y0,r.x0,r.x1),(r.y1,r.x0,r.x1)]
        W=[w for w in pg.get_text('words') if w[1]>60 or w[4] not in('Page','|')]
        mid=[v for v in V if 200<v<400]; x=max(set(mid),key=mid.count) if mid else None
        if p==a or x is None: print(n,p,'split',x,'H',len(H),sorted(set(round(h[0]) for h in H))[:12], pg.rect)
        if x is None: x=pg.rect.width/2
        ys=sorted(set(round(h[0]) for h in H)); ys=[y for i,y in enumerate(ys) if i==0 or y-ys[i-1]>3]
        out.append((p,x,ys,lines([w for w in W if (w[0]+w[2])/2<x]),lines([w for w in W if (w[0]+w[2])/2>=x])))
    json.dump(out,open(f'cols_{n}.json','w'))
