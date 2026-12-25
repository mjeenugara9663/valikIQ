"""Builds the page. Run from the repository root.
  python3 tools/build.py            the website: index.html, app.js, style.css, supabase.js and data/
  python3 tools/build.py --offline  one file that works without internet or accounts: VakilIQ-offline.html"""
import re,json,base64,html,os,sys
br=json.load(open('src/brand.json',encoding='utf8'))
fonts,logo,court,icons=br['fonts'],br['logo'],br['court'],br['icons']
ico=lambda i:'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'
P=[('Pro','Keep matters, dates, fees and notes in one place.','Partly working here',0,'ok'),('AI','Get answers that show their sources.','Sample answers only',2,''),('Library','Read Acts and judgments with their sources.','Working here',7,'ok'),('Docs','Start notices and agreements from a template.','Planned',3,''),('Firms','Share work across a team.','Planned',4,'')]
prod=''.join(f'<button class="card" data-prod="{n}">{ico(i)}<h3>VakilIQ {n}</h3><p>{d}</p><span class="tag {c}">{s}</span></button>' for n,d,s,i,c in P)
later=''.join(f'<button data-prod="{n}">{t}</button>' for n,t in [('Connect','Case updates for clients'),('Learn','Study tools for students'),('Business','Contracts and compliance for businesses')])
plans=''.join(f'<div class="card {"featured" if i==3 else ""}"><h3>{t}</h3><strong>{p}</strong><p>{d}</p><button class="btn {"" if i==3 else "outline"}" data-early="{t}">Ask for access</button></div>' for i,(t,p,d) in enumerate([('Citizen Basic','Free','Topics and consultation checklists'),('Student','₹99','Case studies and mock exams'),('Advocate','₹299','Case diary, clients and fees'),('Advocate Pro','₹699','Practice tools plus AI drafting'),('Law Firm','₹1,999+','Team assignments and reports'),('Enterprise','Custom','Business workflows and support')]))
steps=''.join(f'<div class="step"><b>{a}</b><h3>{t}</h3><p>{p}</p></div>' for a,t,p in [('Phase 1, started here','Law library and advocate desk','Acts, judgments and sources, with cases, calendar, clients and billing.'),('Phase 2','AI assistance','Research, summaries and drafting that quote the library and link to it.'),('Phase 3','Client portal','Consultation requests and case updates, subject to professional rules.'),('Phase 4','Teams and learning','Firm management, business tools and student resources.')])
b=open('src/page.html',encoding='utf8').read()
for k,v in {'LOGO':logo,'COURT':court,'PRODUCTS':prod,'LATER':later,'PLANS':plans,'STEPS':steps,**{f'I{i}':ico(i) for i in range(8)}}.items(): b=b.replace('{{'+k+'}}',v)
order=['arnesh','antil','pooja','ebc','vineeta','arjun','dhc7887','fao37','bns','bnss','bsa','so2790']
ks=sorted([f[:-5] for f in os.listdir('proof') if f.endswith('.webp')],key=lambda k:(order.index(k.rsplit('-',1)[0]),int(k.rsplit('-',1)[1])))
img={k:'data:image/webp;base64,'+base64.b64encode(open(f'proof/{k}.webp','rb').read()).decode() for k in ks}
ocr={k:(open(f'proof/{k}.txt').read() if os.path.exists(f'proof/{k}.txt') else '') for k in ks}
fav="data:image/svg+xml,"+__import__('urllib.parse',fromlist=['quote']).quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#103f36"/><g transform="translate(8 8)" fill="none" stroke="#fcfaf3" stroke-width="3"><path d="M24 4v35M6 14l18-5 18 5M14 41h20M10 14L3 28h14zm28 0-7 14h14z"/><circle cx="24" cy="7" r="4" fill="#e08a4f" stroke="none"/></g></svg>')
desc='A digital law office for advocates in India. Read central Acts, old and new criminal law, and court judgments, with a link to the source of every item.'
js=lambda x:json.dumps(x,ensure_ascii=False).replace('</','<\\/')
import zlib,shutil
OFF='--offline' in sys.argv
data=lambda k:open(f'data/{k}.b64').read()
unz=lambda s:json.loads(zlib.decompress(base64.b64decode(s)))
IDX=unz(data('idx'))
import re as _r
c=open('src/content.js',encoding='utf8').read()
N={'a':len(IDX['A']),'s':sum(a[6] for a in IDX['A']),'w':len(IDX['W']),'m':len(IDX['M'])}
def _checked():
    g=[m.group(1).split() for m in _r.finditer(r"'([0-9a-z ]+)'\.split\(' '\)\.join",c[c.index('const CHECKED'):c.index('const EXTRA_MAP')])]
    S={(a,n) for a,ns in zip(('A1860-45','A1974-2','A1872-1'),g) for n in ns}
    sl=lambda n:_r.sub(r'\(.*$','',n).lower()
    x=_r.findall(r"\['(A[\d-]+)', '(\w+)', 'A[\d-]+', '[\w()]+', '(\w+)'",c[c.index('const EXTRA_MAP'):])
    return sum((m[0],sl(m[1])) in S for m in IDX['M'])+sum(k=='primer' or (a,sl(n)) in S for a,n,k in x)
N['ok']=_checked(); Njs='const N = '+js(N)+';'
meta=f'''<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>VakilIQ by Vrisama | Your digital law office</title>
<meta name="description" content="{desc}"><meta property="og:title" content="VakilIQ, your digital law office"><meta property="og:description" content="{desc}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary"><meta name="theme-color" content="#103f36"><link rel="icon" href="{fav}">'''
if not OFF:
    st=json.load(open('settings.json')); acc=bool(st['supabaseUrl'] and st['supabaseKey']); S=os.environ.get('OUT','.'); os.makedirs(S+'/data',exist_ok=True)
    def one(a,z):
        global b
        assert a in b,a; b=b.replace(a,z)
    if acc:
        one('AI, sign-up, payments and court connections are off.','AI, payments and court connections are off.')
        one('<button class="btn early" data-early="Advocate">Get early access</button>','<a class="btn early" id="acct" href="#/signin">Sign in</a>')
        one('Anything you add stays in this browser. There are no made-up','Anything you add is saved to your account. There are no made-up')
        one('<button class="btn" data-early="Advocate">Get early access</button>','<button class="btn" data-early="Advocate">Create an account</button>')
    w=lambda f,t:open(S+'/'+f,'w',encoding='utf8').write(t)
    w('style.css',fonts+open('src/style.css',encoding='utf8').read()+open('src/account.css',encoding='utf8').read())
    app='/* Built by tools/build.py. Edit the files in src/ instead. */\n'+Njs+'\nconst SITE = '+js({'supabaseUrl':st['supabaseUrl'],'supabaseKey':st['supabaseKey'],'lock':bool(acc and st.get('lockLibrary'))})+';\n'+c+'\nconst OCR='+js(ocr)+';\nconst IMG='+js({k:f'proof/{k}.webp' for k in ks})+';\n'+open('src/account.js',encoding='utf8').read()+'\n'+open('src/app.js',encoding='utf8').read()
    w('app.js',app); shutil.copy('vendor/supabase.js',S+'/supabase.js')
    import hashlib; ver=hashlib.sha256(app.encode()+open(S+'/style.css','rb').read()).hexdigest()[:10]
    csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src data:; connect-src 'self' "+st['supabaseUrl']+"; object-src 'none'; base-uri 'self'; form-action 'self'"
    w('index.html',f'''<!doctype html><html lang="en"><head><meta http-equiv="Content-Security-Policy" content="{csp}">{meta}<link rel="canonical" href="{st['siteUrl']}/"><link rel="stylesheet" href="style.css?v={ver}"></head><body>
{b}
<script src="supabase.js?v={ver}"></script><script src="app.js?v={ver}"></script></body></html>''')
    for f in os.listdir(S+'/data'):
        if f.endswith('.bin'): os.remove(f'{S}/data/{f}')
    put=lambda n,s:open(f'{S}/data/{n}.bin','wb').write(base64.b64decode(s))
    for k in ('idx','state','sub','reg'): put(k,data(k))
    for k,q in (('acts','CA'),('supp','CW')):
        t=data(k)
        for i,(o_,l_) in enumerate(IDX[q]): put(f'{k}-{i}',t[o_:o_+l_])
    n=[f for f in os.listdir(S+'/data') if f.endswith('.bin')]; print('website built. accounts:', 'on' if acc else 'off',', law files:',len(n),round(sum(os.path.getsize(f'{S}/data/{f}') for f in n)/1e6,1),'MB',N); sys.exit()
out=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>VakilIQ by Vrisama | Your digital law office</title>
<meta name="description" content="{desc}"><meta property="og:title" content="VakilIQ, your digital law office"><meta property="og:description" content="{desc}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary"><meta name="theme-color" content="#103f36"><link rel="icon" href="{fav}">
<style>{fonts}
{open('src/style.css',encoding='utf8').read()}</style></head><body>
{b}
<script>
{open('src/content.js',encoding='utf8').read()}
{Njs}
const OCR={js(ocr)};
const IMG={js(img)};
</script>
'''+''.join(f'<script type="text/plain" id="d-{k}">{open(f"data/{k}.b64").read()}</script>\n' for k in ['idx','acts','supp','state','sub','reg'])+f'''<script>
{open('src/app.js',encoding='utf8').read()}</script></body></html>'''
dst=next((a for a in sys.argv[1:] if a!='--offline'),'VakilIQ-offline.html')
open(dst,'w',encoding='utf8').write(out); print(dst,round(len(out.encode())/1e6,1),'MB',len(ks),'images')
