import json,re,zlib,base64
B='/home/claude/build/'; V='/home/claude/valikiq/data/'
z=lambda o:base64.b64encode(zlib.compress(json.dumps(o,ensure_ascii=False,separators=(',',':')).encode(),9)).decode()
uz=lambda s:json.loads(zlib.decompress(base64.b64decode(s)))
exec(open(B+'corr.py').read().split("for k,v in p.items():")[0])
p={k:re.sub(r'sub- section','sub-section',v) for k,v in p.items()}
CORR={ # section -> (function, note)
 '12':(lambda t:t.replace('Chief udicial','Chief Judicial'),'A missing letter in “Judicial” was put back.'),
 '16':(lambda t:t.replace('Magistrates. (1)','(1)',1),'A word of the heading had slipped into the text.'),
 '33':(lambda t:t.replace('(xii) sections 331 and 332, upon the person so aware, forthwith give information to the nearest Magistrate or police officer of such commission or intention.','(xii) sections 331 and 332, '+p['33']),'The words “shall, in the absence of any reasonable excuse, the burden of proving which excuse shall lie” were missing.'),
 '53':(lambda t:t.replace('nominated by such arrested person not available, by a registered medical practitioner soon after the arrest is made:','nominated by such arrested person.'),'Stray words at the end were removed.'),
 '58':(lambda t:p['58'],'The dataset had the text of section 59 here. It was replaced with the text of section 58.'),
 '145':(lambda t:t.replace('willfully','wilfully'),'One spelling was corrected.'),
 '189':(lambda t:t.replace('reasonable round of','reasonable ground of'),'“Round” was corrected to “ground”.'),
 '215':(lambda t:t.rstrip()+' '+p['215'],'Sub-sections (2), (3) and (4) were missing.'),
 '219':(lambda t:t.rstrip()+' '+p['219'],'Sub-section (7) was missing.')}
idx=uz(open(V+'idx.b64').read()); acts=open(V+'acts.b64').read()
ch=[uz(acts[o:o+l]) for o,l in idx['CA']]
A='A2023-46'; c=next(x for x in ch if A in x); 
for r in c[A]['s']:
    if r[0]=='16': r[2]='Local Jurisdiction of Executive Magistrates.'
    if r[0] in CORR:
        new=CORR[r[0]][0](r[3]); 
        if new==r[3]: print('already or no change',r[0])
        r[3]=new
for a,txt in (('A2023-45','1'),('A2023-47','1')):
    k=next(x for x in ch if a in x); r=next(r for r in k[a]['s'] if r[0]==txt); i=re.search(r'date1',r[3]); print(a,'date1' if i else '-'); r[3]=r[3].replace('date1','date',1) if i else r[3]
idx['H'][A]='\n'.join('16\t'+l.split('\t')[1]+'\tLocal Jurisdiction of Executive Magistrates.' if l.startswith('16\t') else l for l in idx['H'][A].split('\n'))
blob=[];off=0;CA=[]
for x in ch: b=z(x); blob.append(b); CA.append([off,len(b)]); off+=len(b)
idx['CA']=CA; open(V+'acts.b64','w').write(''.join(blob)); open(V+'idx.b64','w').write(z(idx))
# word check of the corrected sections against the Gazette
N=lambda t:re.sub(r'[^a-z0-9]','',re.sub(r'\(\d+ of \d{4}\)','',t).lower())
S={r[0]:r for r in c[A]['s']}
for k in CORR: print(k,'in Gazette or reference:',N(S[k][3]) in N(G) or N(S[k][3]) in N(R))
# old to new
rows=json.load(open(B+'maprows.json')); P={'A1860-45':0,'A1974-2':1,'A1872-1':2}
def lab(sl,sub):
    if not sl: return ''
    sub=re.sub(r'(?<=\d\))\((?=\d)',', (',sub); return re.sub(r'-?[a-z]+$',lambda m:m[0].upper(),sl)+sub
M=[]
for o,os_,ob,n,ns,nb,k,pg in rows:
    r=[P[o],lab(os_,ob),os_,lab(ns,nb),ns,k,pg]
    if r not in M: M.append(r)
miss=['13','15','16','55a','56','58','59','61','62','138a','142','161','162','163','164','165','165a','216b','226','232','247','249','309','310','311','478','480','490','492']
M+=[[0,lab(x,''),x,'','','x',0] for x in miss]+[[2,'2','2','','','x',0]]
sched=json.load(open(B+'sched_final.json')); SC=[]; cur=''
for r in sched:
    if r[0]: cur=re.sub(r'\s','',r[0])
    SC.append([cur,1 if r[0] else 0,*r[1:]])
notes=['In regard to offences under the Bharatiya Nyaya Sanhita, the entries in the second and third columns against a section the number of which is given in the first column are not intended as the definition of, and the punishment prescribed for, the offence in the Bharatiya Nyaya Sanhita, but merely as indication of the substance of the section.','In this Schedule, (i) the expression "Magistrate of the first class" and "any Magistrate" does not include Executive Magistrates; (ii) the word "cognizable" stands for "a police officer may arrest without warrant"; and (iii) the word "non-cognizable" stands for "a police officer shall not arrest without warrant".']
other=[['If punishable with death, imprisonment for life, or imprisonment for more than 7 years.','Cognizable.','Non-bailable.','Court of Session.'],['If punishable with imprisonment for 3 years and upwards but not more than 7 years.','Cognizable.','Non-bailable.','Magistrate of the first class.'],['If punishable with imprisonment for less than 3 years or with fine only.','Non-cognizable.','Bailable.','Any Magistrate.']]
g=N(G); print('notes ok',[N(x) in g for x in notes],'other ok',[N(x[0]) in g for x in other])
forms=json.load(open(B+'forms.json'))
json.dump(dict(m=M,s=SC,n=notes,o=other,f=forms,c={A+':'+k:v[1] for k,v in CORR.items()}),open(B+'official.json','w'),ensure_ascii=False)
print(len(M),len(SC),len(forms),[r for r in M if r[1].startswith('351') or r[3].startswith('309')][:5],[r for r in M if 'I' in r[1] and r[5]=='m'][:4],[r for r in M if r[3].startswith(('351','8(6)','146'))])
