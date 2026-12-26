"""Compares every quote in src/flow-data.js with the law text in data/ and the rules in src/. Fails if one does not match word for word.
Usage: python3 -I tools/check_flow.py   (run from the repository folder, with data/ unlocked)"""
import base64,gzip,json,re,subprocess,sys,zlib
def dec(r):
    for f in (gzip.decompress,zlib.decompress,lambda x:zlib.decompress(x,-15)):
        try: return json.loads(f(r))
        except Exception: pass
rd=lambda n:open(f'data/{n}.b64').read()
I=dec(base64.b64decode(rd('idx'))); A={}
for n,k in (('acts','CA'),('supp','CW')):
    t=rd(n)
    for a,b in I[k]: A.update(dec(base64.b64decode(t[a:a+b])))
js='''const fs=require("fs"),esc=x=>x,num=x=>x,WEB=1,ext=(a,b)=>b,$=()=>null,V={},AV={},libTop=()=>"";const rd=f=>fs.readFileSync(f,"utf8");
const lim=rd("src/limitation.js");const out=new Function("ext","esc","WEB","V","AV",lim.slice(0,lim.indexOf("const LIMWHEN"))+rd("src/cpc-rules.js")+rd("src/flow-data.js")+";return {BARS,LONGER,KCPC,FLOWS,ROUTES,XRULES,XWIT,CPCR,LIMS,FA,FCASES}")(ext,esc,1,V,AV);
const q=[],r=[];const add=(w,a,b)=>q.push([w,a,b]);
out.FLOWS.forEach(f=>f.steps.forEach(s=>{const w=f.id+" / "+s.n;add(w,s.r,s.q);(s.m||[]).forEach(m=>r.push([w,m]));(s.off||[]).forEach(o=>add(w+" / "+o[1],o[3],o[4]));}));
out.ROUTES.forEach(p=>p.r.forEach(x=>x.must.forEach(m=>add("route "+p.id+" / "+x.n+" / "+m[0],m[1],m[2]))));
out.BARS.concat(out.LONGER).forEach(x=>add("special Act "+x[0],x[1],x[2]));out.KCPC.forEach(x=>add("Karnataka "+x[0],x[2],x[3]));out.XRULES.forEach(x=>add("rule "+x[0],x[2],x[3]));out.XWIT.forEach(w=>w[1].forEach(x=>add("witness "+w[0]+" / "+x[0].slice(0,40),x[2],x[3])));
console.log(JSON.stringify({q,r,FA:out.FA,cases:Object.keys(out.FCASES),used:out.BARS.map(x=>x[4]).filter(Boolean).concat(out.FLOWS.flatMap(f=>f.steps.flatMap(s=>(s.c||[]).concat((s.off||[]).flatMap(o=>o[5]||[]))))),flows:out.FLOWS.map(f=>f.id),links:out.ROUTES.flatMap(p=>p.r.map(x=>x.flow)),C:Object.fromEntries(out.CPCR.map(c=>[c.k,c.h+" "+c.t])),L:Object.fromEntries(out.LIMS.map(l=>["L"+l.n,JSON.stringify(l)]))}))'''
o=json.loads(subprocess.run(['node','-e',js],capture_output=True,text=True,check=True).stdout)
norm=lambda t:' '+' '.join(re.sub(r'[^\w]+',' ',re.sub(r"[’‘'`]",'',re.sub(r'\d{1,3}\s?\[','',t)).lower()).split())+' '
def text(r):
    if ':' not in r: return o['L'].get(r) or o['C'].get(r)
    a,s=r.split(':'); 
    for x in A[o['FA'][a]]['s']:
        if x[0]==s: return x[2]+' '+x[3]
bad=0
for w,r,q in o['q']:
    t=text(r)
    if not t: print('NO SOURCE',r,'|',w); bad+=1; continue
    if norm(q) not in norm(t): print('NOT IN THE TEXT',r,'|',w,'|',q); bad+=1
    if len(q.split())<4: print('TOO SHORT',r,'|',w,'|',q); bad+=1
for w,r in o['r']:
    if not text(r): print('NO SOURCE',r,'|',w); bad+=1
for c in o['used']:
    if c not in o['cases']: print('NO JUDGMENT',c); bad+=1
for l in o['links']:
    if l not in o['flows']: print('NO FLOW',l); bad+=1
print(len(o['q']),'quotes checked,',len(o['r']),'more references,',bad,'problems'); sys.exit(1 if bad else 0)
