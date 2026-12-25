import json,re,pandas as pd,sys
D='/home/claude/dl/openlaws/data/'
s=pd.read_parquet(D+'indian_central_act_sections.parquet')
SL={a:dict(zip(x.slug,x.heading)) for a,x in s[s.act_id.isin(['A1860-45','A2023-45','A1974-2','A2023-46','A1872-1','A2023-47'])].groupby('act_id')}
print({k:len(v) for k,v in SL.items()})
PAIR=[('A1860-45','A2023-45'),('A1974-2','A2023-46'),('A1872-1','A2023-47')]
num=re.compile(r'^(?:Section\s+)?(\d{1,3})(?:-(?=I\b))?\s?([A-Z]{0,3})\.?\s*((?:\([0-9a-zA-Z]+\)(?:,\s*\d+\s*(?=\())?\s*)*)\s*([.,\-–]|\s|$|‘|’|“)(.*)')
def items(lines,side,base=None):
    out=[]
    for y,t in lines:
        t=t.strip()
        if re.match(r'^376D of Indian|^338, knowing|^153 and 154',t): out[-1][3]+=' '+t; continue
        if re.match(r'^(Deleted|Omitted|Repealed)\b',t,re.I): out.append([y,'DEL','',t]); continue
        if re.match(r'^New\b',t,re.I): out.append([y,'NEW','',t]); continue
        if re.match(r'^CHAPTER|^PART\b',t): out.append([y,'CH','',t]); continue
        m=num.match(t)
        if m: out.append([y,m[1]+m[2],re.sub(r'\s','',m[3]),m[5].strip()]); continue
        if out: out[-1][3]+=' '+t
        else: out.append([y,'?','',t])
    return out
if __name__=='__main__':
    for o,n in PAIR:
        R=json.load(open(f'map_{n}.json')); print('=====',n)
        odd=0
        for p,c in R:
            if len(c)<2: print(p,'cells',c); continue
            L=items(c[0],'n'); Q=items(c[1],'o')
            bad=[i for i in L if i[1] not in ('DEL','CH','NEW','?') and i[1] not in SL[n]]+[i for i in Q if i[1] not in ('NEW','CH','DEL','?') and i[1] not in SL[o]]
            q=[i for i in L+Q if i[1]=='?']
            if bad or (len(L)>1 and len(Q)>1) or q:
                odd+=1
                if len(sys.argv)>1 and sys.argv[1]==n: print(p,'BAD' if bad else '', '|'.join(i[1]+i[2]+' '+i[3][:28] for i in L),' || ','|'.join(i[1]+i[2]+' '+i[3][:28] for i in Q))
        print('odd',odd,'of',len(R))
