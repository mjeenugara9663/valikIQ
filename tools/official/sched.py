import pymupdf,re,json,warnings; warnings.filterwarnings('ignore')
U='/mnt/user-data/uploads/'
d=pymupdf.open(U+'BNSS2023.pdf')
def cell(pg,c):
    x0,y0,x1,y1=c; W=[w for w in pg.get_text('words') if x0-1<=(w[0]+w[2])/2<=x1+1 and y0-1<=(w[1]+w[3])/2<=y1+1]
    W.sort(key=lambda w:(w[5],w[6],w[7])); return ' '.join(w[4] for w in W)
rows=[];p=263;end=0
while p<=339:
    pg=d[p-1]; T=[t for t in pg.find_tables().tables]
    txt=pg.get_text()
    if 'THE SECOND SCHEDULE' in txt.upper() and p>300: print('second schedule at',p); break
    for t in T:
        for r in t.rows:
            c=[cell(pg,x) if x else '' for x in r.cells]; rows.append((p,t.col_count,c))
    p+=1
print(len(rows),{k:sum(r[1]==k for r in rows) for k in set(r[1] for r in rows)})
json.dump(rows,open('sched_raw.json','w'),ensure_ascii=False)
for r in rows[:14]+rows[60:80]: print(r[0],r[1],[x[:46] for x in r[2]])
print('...'); 
for r in rows[-14:]: print(r[0],r[1],[x[:60] for x in r[2]])
