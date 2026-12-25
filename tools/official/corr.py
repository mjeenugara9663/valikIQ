import re,subprocess,json,pandas as pd
U='/mnt/user-data/uploads/'; D='/home/claude/dl/openlaws/data/'
s=pd.read_parquet(D+'indian_central_act_sections.parquet').set_index('id')
def T(f):
    t=subprocess.run(['pdftotext','-raw',U+f,'-'],capture_output=True,text=True).stdout.replace('ﬁ','fi').replace('ﬂ','fl')
    t='\n'.join(l for l in t.split('\n') if not re.search(r'^\s*\d+\s*$|Page \|?\s*\d|P a g e|HomePage|GAZETTE OF INDIA|EXTRAORDINARY|\[Part II|Sec\. 1\]|^\s*[_ ]+$',l))
    return re.sub(r'\s+',' ',t)
R=T('BNSS2023.pdf'); G=T('GazetteBNSS2023.pdf')
def cut(a,b,src=R,k=-1):
    i=[m.start() for m in re.finditer(a,src)][k]; j=re.compile(b).search(src,i).start(); return src[i:j].strip()
N=lambda t:re.sub(r'[^a-z0-9]','',t.lower())
p={}
p['58']=cut(r'No police officer shall detain in custody',r'Police to report apprehensions')
p['215']=cut(r'\(2\) Where a complaint has been made by a public servant',r'(Procedure for witnesses|216\.)')
p['219']=cut(r'\(7\) The provisions of this section apply to the abetment of, or attempt',r'(Prosecution of offences|220\.)')
p['33']=cut(r'shall, in the absence of any reasonable excuse',r'\(2\) For the purposes of this section, the term')
for k,v in p.items():
    print('##',k,len(v),v[:3000]); print('   word for word in Gazette:',N(v) in N(G))
    if N(v) not in N(G):
        # sentence by sentence
        for q in re.split(r'(?<=[.;:]) ',v): 
            if N(q) not in N(G): print('      ?',q[:200])
t=s.loc['A2023-46:53'].full_text; print('53 SITE',t); print('53 REF',cut(r'53\. \(1\) When any person is arrested',r'54\.',G))
print('145 GAZ',cut(r'wil+fully avoiding service',r'the Magistrate may',G)); print('189',cut('sufficient evidence or reasonable','suspicion',G)); 
i=G.find('CLASSIFICATION'); print([m.group(0) for m in re.finditer(r'.{60}(?:hurt|person|whom).{0,40} (?:is|was) used.{30}',G[:i])][:4])
t=s.loc['A2023-46:33'].full_text; print(t[t.index('(xii)'):t.index('(2) For')])
