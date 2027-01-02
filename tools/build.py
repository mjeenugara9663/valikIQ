"""Builds the page. Run from the repository root.
  python3 tools/build.py            the website: index.html, app.js, style.css, supabase.js and data/
  python3 tools/build.py --offline  one file that works without internet or accounts: VakilIQ-offline.html"""
import re,json,base64,html,os,sys
br=json.load(open('src/brand.json',encoding='utf8'))
fonts,logo,court,icons=br['fonts'],br['logo'],br['court'],br['icons']
ico=lambda i:'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'
st0=json.load(open('settings.json')); AION='--offline' not in sys.argv and bool(st0['supabaseUrl'] and st0['supabaseKey'])
P=[('Pro','Keep matters, dates, fees and notes in one place.','Working here',0,'ok'),('AI',*(('Prepare a case, with the section behind every point.','On trial') if AION else ('Get answers that show their sources.','Sample answers only')),2,''),('Library','Read Acts and judgments with their sources.','Working here',7,'ok')]
prod=''.join(f'<button class="card" data-prod="{n}">{ico(i)}<h3>VakilIQ {n}</h3><p>{d}</p><span class="tag {c}">{s}</span></button>' for n,d,s,i,c in P)
later=''.join(f'<button data-prod="{n}">{t}</button>' for n,t in [('Docs','Document templates'),('Firms','Sharing work in a team'),('Connect','Case updates for clients'),('Learn','Study tools for students'),('Business','Contracts and compliance for businesses')])
plans='<div class="card featured"><h3>Normal</h3><strong>₹499</strong><p>Law library, case diary, clients and fees, and 20 AI drafts in 30 days</p><a class="btn" href="plans.html">See plan and price</a></div>'
steps=''.join(f'<div class="step"><b>{a}</b><h3>{t}</h3><p>{p}</p></div>' for a,t,p in [('Phase 1, started here','Law library and advocate desk','Acts, judgments and sources, with cases, calendar, clients and billing.'),('Phase 2','AI assistance','Research, summaries and drafting that quote the library and link to it.'),('Phase 3','Client portal','Consultation requests and case updates, subject to professional rules.'),('Phase 4','Teams and learning','Firm management, business tools and student resources.')])
st=json.load(open('settings.json')); LOCK='--offline' not in sys.argv and bool(st['supabaseUrl'] and st['supabaseKey'] and st.get('lockLibrary'))
b=open('src/page.html',encoding='utf8').read()
court2=re.sub(r'url\(#([\w-]+)\)',r'url(#l-\1)',re.sub(r'\bid="([\w-]+)"',r'id="l-\1"',court)).replace('href="#','href="#l-') # the drawing appears twice, so its ids must differ
b=b.replace('{{LAND}}',open('src/land.html',encoding='utf8').read().replace('{{COURT}}',court2) if LOCK else '').replace('{{HOMEHID}}',' hidden' if LOCK else '').replace('{{OUTNAV}}','<a class="lo" href="#get">What you get</a><a class="lo" href="#start">How to start</a><a class="lo" href="#from">Sources</a>' if LOCK else '')
LANG='' if '--offline' in sys.argv else '<label class="langb"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.6 6 3.6 9s-.6 6-3.6 9c-3-3-3.6-6-3.6-9s.6-6 3.6-9z"/></svg><span class="vh">Language, ಭಾಷೆ, भाषा</span><select class="langsel" translate="no"><option value="en">English</option><option value="kn" lang="kn">ಕನ್ನಡ</option><option value="hi" lang="hi">हिन्दी</option></select></label>'
CHECKED=re.search(r"const LAWCHECKED = '([^']+)'",open('src/content.js',encoding='utf8').read())[1] # shown at the top of every page
for k,v in {'CHECKED':CHECKED,'LANG':LANG,'LOGO':logo,'COURT':court,'PRODUCTS':prod,'LATER':later,'PLANS':plans,'STEPS':steps,**{f'I{i}':ico(i) for i in range(8)}}.items(): b=b.replace('{{'+k+'}}',v)
order=['arnesh','antil','pooja','ebc','vineeta','arjun','dhc7887','fao37','bns','bnss','bsa','so850','so848','so849','so2790']
ks=sorted([f[:-5] for f in os.listdir('proof') if f.endswith('.webp')],key=lambda k:(order.index(k.rsplit('-',1)[0]),int(k.rsplit('-',1)[1])))
img={k:'data:image/webp;base64,'+base64.b64encode(open(f'proof/{k}.webp','rb').read()).decode() for k in ks}
ocr={k:(open(f'proof/{k}.txt').read() if os.path.exists(f'proof/{k}.txt') else '') for k in ks}
fav="data:image/svg+xml,"+__import__('urllib.parse',fromlist=['quote']).quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#103f36"/><g transform="translate(8 8)" fill="none" stroke="#fcfaf3" stroke-width="3"><path d="M24 4v35M6 14l18-5 18 5M14 41h20M10 14L3 28h14zm28 0-7 14h14z"/><circle cx="24" cy="7" r="4" fill="#e08a4f" stroke="none"/></g></svg>')
desc='Legal software for advocates in India: central and Karnataka Acts, IPC to BNS, Supreme Court judgments, AI drafting and a case diary, with a source for every law.'; TITLE='Legal software for advocates in India | VakilIQ by Vrisama'
js=lambda x:json.dumps(x,ensure_ascii=False).replace('</','<\\/')
import zlib,shutil
OFF='--offline' in sys.argv
KEYF='.library-key'
def key():
    if not os.path.exists(KEYF): sys.exit('Missing .library-key. It is the value in the database table private.library_key.')
    return base64.b64decode(open(KEYF).read())
def data(k):
    if os.path.exists(f'data/{k}.b64'): return open(f'data/{k}.b64').read()
    sys.exit(f'Missing data/{k}.b64. Run tools/unpack.py first.')
unz=lambda s:json.loads(zlib.decompress(base64.b64decode(s)))
IDX=unz(data('idx'))
OF=unz(data('official'))
c=open('src/content.js',encoding='utf8').read()
N={'a':len(IDX['A']),'s':sum(a[6] for a in IDX['A']),'w':len(IDX['W'])}
NC=len(unz(data('cases'))['c']); Njs='const N = '+js(N)+';\nconst NCASES = '+str(NC)+';'
b=b.replace('{{NK}}',str(sum(1 for x in IDX['W'] if x[0].startswith('ka/')))).replace('{{NA}}',str(N['a'])).replace('{{NC}}',f'{NC:,}').replace('{{NO}}',str(len(OF['s'])))
# what Google reads about the site. It must say only what the page says.
LD=js({'@context':'https://schema.org','@graph':[{'@type':'WebSite','name':'VakilIQ','alternateName':'VakilIQ by Vrisama','url':st['siteUrl']+'/'},{'@type':'Organization','name':'VakilIQ','url':st['siteUrl']+'/','logo':st['siteUrl']+'/icons/icon-512.png'}]})
meta=f'''<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{TITLE}</title>
<meta name="description" content="{desc}"><meta property="og:title" content="VakilIQ, your digital law office"><meta property="og:description" content="{desc}"><meta property="og:type" content="website"><meta property="og:site_name" content="VakilIQ"><meta property="og:url" content="{st['siteUrl']}/"><meta property="og:image" content="{st['siteUrl']}/icons/share.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#103f36"><link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png"><link rel="icon" href="{fav}"><script type="application/ld+json">{LD}</script>'''
if OFF: b=b.replace('<a href="#/how-to">How to use VakilIQ</a>','') # the offline copy has no videos
if not OFF:
    acc=bool(st['supabaseUrl'] and st['supabaseKey']); S=os.environ.get('OUT','.'); os.makedirs(S+'/data',exist_ok=True)
    def one(a,z):
        global b
        assert a in b,a; b=b.replace(a,z)
    if acc:
        one('Preview. <strong>','<strong>'); one(' AI, sign-up, payments and court connections are off.',' AI drafting is on trial, so check every draft before you use it.')
        one('<a href="#demo">Desk</a>','<a href="#/case-plan">Case plan</a><a href="#/case-study">Case study</a><a href="#/drafts">Drafts</a><a href="#/training">Training</a><a href="#demo">Desk</a>')
        one('<a href="#/library">Law library</a><a href="#/old-new">Old to new law</a><a href="#/offences">Arrest and bail</a><a href="#/forms">Court forms</a>','<a href="#/library">Law library</a><a href="#/karnataka">Karnataka</a><a href="#/old-new">Old to new law</a>')
        one('<a class="lnk" href="#/library">Open the law library</a> <a class="lnk" href="#/example">See a worked example</a>','<a class="lnk" href="#/case-plan">Plan a case, step by step</a> <a class="lnk" href="#/case-study">Prepare a case study</a> <a class="lnk" href="#/drafts">Draft a reply, plaint or application</a> <a class="lnk" href="#/library">Open the law library</a> <a class="lnk" href="#/example">See a worked example</a>')
        one('<button class="btn early" data-early="Advocate">Get early access</button>','<a class="btn early" id="acct" href="#/signin">Sign in</a>')
        one('Anything you add stays in this browser. There are no made-up','Anything you add is saved to your account. There are no made-up')
        one('<button class="btn" data-early="Advocate">Get early access</button>','<button class="btn" data-early="Advocate">Create an account</button>')
    import hashlib,hmac; dver=hashlib.sha256(''.join(data(k) for k in ('idx','acts','supp','state','sub','reg','official','cases','caseterms','casesecs')).encode()+(key() if LOCK else b'')).hexdigest()[:10]
    w=lambda f,t:open(S+'/'+f,'w',encoding='utf8').write(t)
    # language packs: src/lang.tsv has one line for each wording: English, Kannada, Hindi
    packs={'kn':{},'hi':{}}; mark=lambda s:(sorted(re.findall(r'</?[a-i]>',s)),len(re.findall(r'#',s)),len(re.findall(r'\{\d?\}',s)))
    for i,l in enumerate(open('src/lang.tsv',encoding='utf8').read().split('\n'),1):
        if not l.strip() or l.startswith('//'): continue
        q=l.split('\t'); assert len(q)==3,f'src/lang.tsv line {i}: needs English, Kannada and Hindi'
        for k,t in (('kn',q[1]),('hi',q[2])):
            assert q[0] not in packs[k],f'src/lang.tsv line {i}: given twice: {q[0]}'
            assert mark(q[0])==mark(t),f'src/lang.tsv line {i}: links, numbers or blanks differ in {k}: {t}'
            packs[k][q[0]]=t
    os.makedirs(S+'/lang',exist_ok=True); [w(f'lang/{k}.json',json.dumps(v,ensure_ascii=False,separators=(',',':'))) for k,v in packs.items()]; LV=hashlib.sha256(json.dumps(packs).encode()).hexdigest()[:10]
    w('style.css',fonts+open('src/style.css',encoding='utf8').read()+open('src/account.css',encoding='utf8').read()+open('src/lang.css',encoding='utf8').read())
    import subprocess; subprocess.run([sys.executable,'-I','tools/check_flow.py'],check=True) # every quote in the case flow must stand in the law text
    app='/* Built by tools/build.py. Edit the files in src/ instead. */\n'+Njs+'\nconst SITE = '+js({'supabaseUrl':st['supabaseUrl'],'supabaseKey':st['supabaseKey'],'lock':LOCK,'url':st['siteUrl'],'v':dver,'lv':LV})+';\n'+c+'\nconst OCR='+js(ocr)+';\nconst IMG='+js({k:f'proof/{k}.webp' for k in ks})+';\n'+open('src/account.js',encoding='utf8').read()+'\nconst AISAMPLE = '+(js(json.load(open('src/case-example.json',encoding='utf8'))) if os.path.exists('src/case-example.json') else 'null')+';\n'+open('src/ai.js',encoding='utf8').read()+'\nconst REPSAMPLE = '+(js(json.load(open('src/reply-example.json',encoding='utf8'))) if os.path.exists('src/reply-example.json') else 'null')+';\n'+open('src/cpc-rules.js',encoding='utf8').read()+'\n'+''.join('const '+n+' = '+(js(json.load(open(f'src/{f}-example.json',encoding='utf8'))) if os.path.exists(f'src/{f}-example.json') else 'null')+';\n' for n,f in (('WSSAMPLE','written'),('PLSAMPLE','plaint'),('APSAMPLE','application')))+open('src/kannada-tables.js',encoding='utf8').read()+open('src/kannada.js',encoding='utf8').read()+'\n'+open('src/reply.js',encoding='utf8').read()+'\n'+open('src/draft.js',encoding='utf8').read()+'\n'+open('src/ilr.js',encoding='utf8').read()+'\n'+open('src/record.js',encoding='utf8').read()+'\n'+open('src/karnataka.js',encoding='utf8').read()+'\n'+open('src/limitation.js',encoding='utf8').read()+'\n'+open('src/cases.js',encoding='utf8').read()+'\n'+open('src/training.js',encoding='utf8').read()+'\n'+''.join(open(f'src/{f}.js',encoding='utf8').read()+'\n' for f in ('case-files','flow-data','flow','plan-ai','plan-case'))+open('src/lang.js',encoding='utf8').read()+'\n'+open('src/app.js',encoding='utf8').read()
    w('app.js',app); shutil.copy('vendor/supabase.js',S+'/supabase.js')
    import hashlib; ver=hashlib.sha256(app.encode()+open(S+'/style.css','rb').read()).hexdigest()[:10]
    csp="default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' "+st['supabaseUrl']+"; media-src 'self' blob: "+st['supabaseUrl']+"; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self'"
    w('index.html',f'''<!doctype html><html lang="en"><head><meta http-equiv="Content-Security-Policy" content="{csp}">{meta}<link rel="canonical" href="{st['siteUrl']}/"><link rel="manifest" href="manifest.webmanifest"><link rel="stylesheet" href="style.css?v={ver}"></head><body{' class="out"' if LOCK else ''}>
{b}
<script src="supabase.js?v={ver}"></script><script src="app.js?v={ver}"></script></body></html>''')
    for f in os.listdir(S+'/data'):
        if f.endswith('.bin'): os.remove(f'{S}/data/{f}')
    def put(n,s):
        d=base64.b64decode(s)
        if LOCK: # AES-GCM. The nonce comes from the content, so files that did not change stay the same.
            from cryptography.hazmat.primitives.ciphers.aead import AESGCM
            iv=hmac.new(key(),n.encode()+b'|'+hashlib.sha256(d).digest(),hashlib.sha256).digest()[:12]; d=iv+AESGCM(key()).encrypt(iv,d,n.encode())
        open(f'{S}/data/{n}.bin','wb').write(d)
    for k in ('idx','state','sub','reg','official','cases','caseterms','casesecs')+tuple(f'casetext-{i}' for i in range((NC+199)//200)): put(k,data(k))
    for k,q in (('acts','CA'),('supp','CW')):
        t=data(k)
        for i,(o_,l_) in enumerate(IDX[q]): put(f'{k}-{i}',t[o_:o_+l_])
    n=[f for f in os.listdir(S+'/data') if f.endswith('.bin')]; import subprocess; subprocess.run([sys.executable,'tools/build_public.py'],check=True); print('website built. accounts:', 'on' if acc else 'off',', library:','locked' if LOCK else 'open',', law files:',len(n),round(sum(os.path.getsize(f'{S}/data/{f}') for f in n)/1e6,1),'MB',N); sys.exit()
out=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>VakilIQ by Vrisama | Your digital law office</title>
<meta name="description" content="{desc}"><meta property="og:title" content="VakilIQ, your digital law office"><meta property="og:description" content="{desc}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary"><meta name="theme-color" content="#103f36"><link rel="icon" href="{fav}">
<style>{fonts}
{open('src/style.css',encoding='utf8').read()}.lgn{{display:none}}</style></head><body>
{b}
<script>
{open('src/content.js',encoding='utf8').read()}
{Njs}
const OCR={js(ocr)};
const IMG={js(img)};
</script>
'''+''.join(f'<script type="text/plain" id="d-{k}">{open(f"data/{k}.b64").read()}</script>\n' for k in ['idx','acts','supp','state','sub','reg','official'])+f'''<script>
const setTitle = t => {{ document.title = t; }}; /* the offline copy is in English only */
{open('src/app.js',encoding='utf8').read()}</script></body></html>'''
dst=next((a for a in sys.argv[1:] if a!='--offline'),'VakilIQ-offline.html')
open(dst,'w',encoding='utf8').write(out); print(dst,round(len(out.encode())/1e6,1),'MB',len(ks),'images')
