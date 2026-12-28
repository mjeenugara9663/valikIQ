"""Builds the pages that anyone, and Google, can read without signing in: the three section tables, robots.txt and sitemap.xml.
Needs no key and no law files. tools/build.py runs it too.   Usage: python3 tools/build_public.py
The rows are in src/section-tables.json: [old section, its heading, new section, its heading]. They come from the Open Laws India dataset (CC0)
and the matches in EXTRA_MAP in src/content.js. The full tables stay behind sign-in."""
import html,json,os,subprocess
S=os.environ.get('OUT','.'); st=json.load(open('settings.json')); SITE=st['siteUrl'].rstrip('/'); T=json.load(open('src/section-tables.json',encoding='utf8')); e=html.escape
CSS='''body{margin:0;background:#fcfaf3;color:#1c2b26;font:17px/1.6 system-ui,sans-serif}header,main,footer{max-width:900px;margin:0 auto;padding:18px 22px}header{display:flex;gap:16px;align-items:center;justify-content:space-between;border-bottom:1px solid #deded1}header a:first-child{display:flex;gap:10px;align-items:center;font:700 24px Georgia,serif;text-decoration:none}main{padding-top:30px}h1{font:400 clamp(30px,5vw,42px)/1.15 Georgia,serif;color:#103f36;margin:0 0 14px}h2{font:400 26px/1.25 Georgia,serif;color:#103f36;margin:40px 0 8px}h3{font:600 18px/1.4 system-ui,sans-serif;margin:22px 0 2px}h3+p{margin-top:2px}a{color:#103f36}.b{display:inline-block;background:#103f36;color:#fcfaf3;border-radius:8px;padding:11px 20px;font:600 16px system-ui,sans-serif;text-decoration:none}.box{background:#eef1e4;border-radius:12px;padding:18px 22px;margin:34px 0}.box h2{margin-top:0}table{border-collapse:collapse;width:100%;font-size:16px}th,td{text-align:left;vertical-align:top;padding:10px 14px 10px 0;border-top:1px solid #deded1}thead th{color:#51615a;font-size:14.5px;border:0}tbody th{white-space:nowrap}td b{white-space:nowrap}small,footer{color:#51615a;font-size:14.5px}footer{border-top:1px solid #deded1;margin-top:40px}@media(max-width:600px){td,th{padding-right:9px;font-size:15px}}'''
NOTE={'124A':'Not the same offence in new words. Compare both sections.','377':'The BNS has no section in its place.','497':'The BNS has no section in its place. The Supreme Court struck down section 497 in 2018.','498A':'Section 85 is the offence. Section 86 says what cruelty means.'}
P=[
 dict(k='ipc',slug='ipc-to-bns',old='IPC',new='BNS',title='IPC to BNS: section table with headings',h1='IPC to BNS section table',
  desc='Find the BNS section for an IPC section: 302, 304A, 307, 376, 420, 498A, 506 and more. Free table with the heading of each old and new section.',
  lead='The Bharatiya Nyaya Sanhita, 2023 (BNS) replaced the Indian Penal Code, 1860 (IPC) from 1 July 2024. This table shows where the IPC sections used most often went.',
  qa=[('What is IPC 420 in the BNS?','Section 318, which deals with cheating. Cheating and dishonestly inducing delivery of property is in section 318(4).'),('What is IPC 302 in the BNS?','Section 103. Punishment for murder is in section 103(1).'),('What is IPC 498A in the BNS?','Sections 85 and 86. Section 85 is the offence and section 86 says what cruelty means.'),('What is IPC 307 in the BNS?','Section 109, attempt to murder.'),('Does the IPC still apply to old cases?','It can. An offence committed before 1 July 2024 is generally charged under the IPC. See section 358 of the BNS, which repeals the IPC and saves what was done under it.')]),
 dict(k='crpc',slug='crpc-to-bnss',old='CrPC',new='BNSS',title='CrPC to BNSS: section table with headings',h1='CrPC to BNSS section table',
  desc='Find the BNSS section for a CrPC section: 41A, 125, 154, 161, 164, 173, 438, 439, 482 and more. Free table with the heading of each section.',
  lead='The Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS) replaced the Code of Criminal Procedure, 1973 (CrPC) from 1 July 2024. This table shows where the CrPC sections used most often went.',
  qa=[('What is CrPC 482 in the BNSS?','Section 528, the inherent powers of the High Court. Take care: section 482 of the BNSS is a different section, on anticipatory bail.'),('What is CrPC 438 in the BNSS?','Section 482, bail for a person who fears arrest (anticipatory bail).'),('What is CrPC 154 in the BNSS?','Section 173, information in cognizable cases. This is the section for an FIR.'),('What is CrPC 125 in the BNSS?','Section 144, maintenance of wives, children and parents.'),('Which law applies to a case that was already pending?','Section 531 of the BNSS deals with this. Appeals, applications, trials, inquiries and investigations pending when the BNSS came into force go on under the CrPC.')]),
 dict(k='evidence',slug='evidence-act-to-bsa',old='Evidence Act',new='BSA',title='Evidence Act to BSA: section table with headings',h1='Evidence Act to BSA section table',
  desc='Find the BSA section for an Indian Evidence Act section: 25, 27, 32, 45, 65B, 101, 114 and more. Free table with the heading of each section.',
  lead='The Bharatiya Sakshya Adhiniyam, 2023 (BSA) replaced the Indian Evidence Act, 1872 from 1 July 2024. This table shows where the Evidence Act sections used most often went.',
  qa=[('What is section 65B of the Evidence Act in the BSA?','Section 63, admissibility of electronic records. The certificate is under section 63(4), and its form is in the Schedule to the BSA.'),('What is section 27 of the Evidence Act in the BSA?','It is now the proviso to section 23, which covers confessions to a police officer.'),('What is section 32 of the Evidence Act in the BSA?','Section 26, statements by a person who is dead or cannot be found.'),('Which law applies to a case that was already pending?','Section 170 of the BSA deals with this. Applications, trials, inquiries, investigations and appeals pending when the BSA came into force go on under the Evidence Act.')])]
def rows(p):
    G={}
    for a,h,b,c in T[p['k']]: G.setdefault((a,h) if a else ('',b),[]).append((b,c))
    out=''
    for (a,h),N in G.items():
        n='<br>'.join(f'<b>{e(b)}</b> {e(c)}' for b,c in N if b) or 'No matching section'
        out+=f'<tr{" id=%ss%s%s"%(chr(34),a.lower(),chr(34)) if a else ""}><th scope="row">{e(a) or "New"}</th><td>{e(h) if a else ""}</td><td>{n}{"<br><small>"+NOTE[a]+"</small>" if p["k"]=="ipc" and a in NOTE else ""}</td></tr>\n'
    return out,sum(1 for a,_ in G if a)
def page(p):
    r,n=rows(p); u=f'{SITE}/{p["slug"]}/'
    ld=json.dumps({'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'VakilIQ','item':SITE+'/'},{'@type':'ListItem','position':2,'name':p['h1'],'item':u}]},ensure_ascii=False)
    return f'''<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'unsafe-inline'; img-src 'self'; object-src 'none'; base-uri 'self'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{e(p['title'])} | VakilIQ</title>
<meta name="description" content="{e(p['desc'])}"><link rel="canonical" href="{u}"><link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png"><meta name="theme-color" content="#103f36">
<meta property="og:type" content="article"><meta property="og:site_name" content="VakilIQ"><meta property="og:title" content="{e(p['title'])}"><meta property="og:description" content="{e(p['desc'])}"><meta property="og:url" content="{u}"><meta property="og:image" content="{SITE}/icons/share.png"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld}</script><style>{CSS}</style></head><body>
<header><a href="/"><img src="/icons/icon-192.png" width="40" height="40" alt="">VakilIQ</a><a class="b" href="/#/signup">Create an account</a></header>
<main><h1>{p['h1']}</h1><p>{p['lead']}</p>
<table><thead><tr><th scope="col">{p['old']}</th><th scope="col">Heading in the {p['old']}</th><th scope="col">{p['new']} section and heading</th></tr></thead><tbody>
{r}</tbody></table>
<p><small>This table has {n} sections of the {p['old']}. A match means the subject moved there. The wording, the punishment and the sub-sections may have changed, so read both sections before you rely on it.</small></p>
<h2>Common questions</h2>
{''.join(f'<h3>{q}</h3><p>{a}</p>' for q,a in p['qa'])}
<div class="box"><h2>See the full table and the words of both sections</h2><p>In VakilIQ you can look up any section of the IPC, CrPC or Evidence Act, compare the old and new wording side by side, and open the official page. A new account is free for the first 30 days.</p><a class="b" href="/#/signup">Create an account</a></div>
<h2>More tables</h2><p>{' &nbsp; '.join(f'<a href="/{q["slug"]}/">{q["old"]} to {q["new"]}</a>' for q in P if q is not p)}</p>
<h2>Where this comes from</h2><p>Section matches and headings: the <a href="https://github.com/kanoonhq/open-laws">Open Laws India dataset</a>, version 0.9.0. A few matches were added from a West Bengal Judicial Academy primer and from the wording of the sections. The official text is in the <a href="https://egazette.gov.in/">Gazette of India</a> and on <a href="https://www.indiacode.nic.in/">India Code</a>.</p></main>
<footer><p>VakilIQ is a research aid, not legal advice. It is independent, and no court or government department runs it. <a href="/">Home</a>. <a href="/pay.html">Price</a>. <a href="/support.html">Support</a>.</p></footer></body></html>
'''
def day(*f): # the date of the last change, from git, so an unchanged page keeps its date
    if subprocess.run(['git','status','--porcelain','--',*f],capture_output=True,text=True).stdout.strip(): return __import__('datetime').date.today().isoformat()
    return subprocess.run(['git','log','-1','--format=%cs','--',*f],capture_output=True,text=True).stdout.strip() or __import__('datetime').date.today().isoformat()
def build():
    w=lambda f,t:(os.makedirs(os.path.dirname(f'{S}/{f}') or '.',exist_ok=True),open(f'{S}/{f}','w',encoding='utf8').write(t))
    for p in P: w(p['slug']+'/index.html',page(p))
    U=[('/',['src/land.html','src/page.html'])]+[(f'/{p["slug"]}/',['src/section-tables.json','tools/build_public.py']) for p in P]+[(f'/{f}',[f]) for f in ('about.html','plans.html','pay.html','support.html')]
    w('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'<url><loc>{SITE}{u}</loc><lastmod>{day(*f)}</lastmod></url>\n' for u,f in U)+'</urlset>\n')
    w('robots.txt',f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
    print('public pages built for',SITE)
if __name__=='__main__': build()
