import json,re,sys
from mapparse import items,SL,PAIR
norm=lambda a,x: next((c for c in (x,x.lower(),re.sub(r'(\d)([A-Z])',r'\1-\2',x).lower()) if c in SL[a]),None)
fix=lambda a: a
def load(n):
    G=[[0,[],[]]]; 
    for k,(p,x,ys,L,R) in enumerate(json.load(open(f'cols_{n}.json'))):
        off=p*1000; f=lambda S:[(y+off,t) for y,t in S if not re.search(r'P a g e|HomePage|Page \|',t)]
        L,R=f(L),f(R); rules=[y+off for y in ys]
        if not L and not R: continue
        top=min([l[0] for l in L+R])
        new=any(y<=top for y in rules)
        bounds=rules
        def gi(y): return sum(1 for b in bounds if b<y-2)
        cur={}
        for side,S in ((1,L),(2,R)):
            for y,t in S: cur.setdefault(gi(y),[p,[],[]])[side].append((y,t))
        for i,k2 in enumerate(sorted(cur)):
            if i==0 and not new and G: G[-1][1]+=cur[k2][1]; G[-1][2]+=cur[k2][2]
            else: G.append(cur[k2])
    return G[1:] if not G[0][1] and not G[0][2] else G
def pairs(n):
    out=[]
    for p,L,Q in load(n):
        L=items(L,'n');Q=items(Q,'o'); bad=('CH','?')
        L=[i for i in L if i[1] not in bad]; Q=[i for i in Q if i[1] not in bad]
        P=[]
        for q in Q:
            c=[l for l in L if l[0]<=q[0]+8]; l=c[-1] if c else (L[0] if L else None); P.append([l,q])
        # heading-only rows hand their match to the first sub-section when that one has none
        for i,l in enumerate(L[:-1]):
            m=L[i+1]
            if l[1]==m[1] and not l[2] and m[2] in('(1)','(a)','(1)(2)(3)') and not any(x[0] is m for x in P):
                for x in P:
                    if x[0] is l: x[0]=m
        for l in L:
            if not any(x[0] is l for x in P): P.append([l,None])
        P.sort(key=lambda x:(L.index(x[0]) if x[0] in L else -1))
        out+=[(int((x[0] or x[1])[0]//1000),*x) for x in P]
    return out
f=lambda i:(i[1]+i[2]) if i else '-'
if __name__=='__main__':
    for o,n in PAIR:
        out=pairs(n)
        b=[(p,x[1]) for p,l,q in out for a,x in ((n,l),(o,q)) if x and x[1] not in('DEL','NEW') and not norm(a,x[1])]
        hn={norm(n,l[1]) for _,l,q in out if l and l[1] not in('DEL','NEW')}; ho={norm(o,q[1]) for _,l,q in out if q and q[1] not in('DEL','NEW')}
        print('==',n,len(out),'unknown',b,'\n new not in table',[x for x in SL[n] if x not in hn],'\n old not in table',[(x) for x in SL[o] if x not in ho])
        if len(sys.argv)>1 and n in sys.argv[1:]:
            print(' ; '.join(f"{p}:{f(l)}<{f(q)}" for p,l,q in out))
