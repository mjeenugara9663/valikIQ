import subprocess,os
from PIL import Image
U='/mnt/user-data/uploads/'; O='/home/claude/valikiq/proof/'
J=[('so850','GazetteNotificationOfBNS_BNSS_BSA.pdf',2,2),('so848','GazetteNotificationOfBNS_BNSS_BSA.pdf',4,2),('so849','GazetteNotificationOfBNS_BNSS_BSA.pdf',6,2),
('bnss','GazetteBNSS2023.pdf',158,158),('bnss','GazetteBNSS2023.pdf',163,163),('bnss','GazetteBNSS2023.pdf',189,189),('bnss','GazetteBNSS2023.pdf',190,190),('bsa','GazetteBSA2023.pdf',46,46),('bsa','GazetteBSA2023.pdf',47,47)]
for k,f,p,q in J:
    subprocess.run(['pdftoppm','-r','115','-f',str(p),'-l',str(p),'-gray','-png',U+f,'/tmp/pp'],check=True); import glob
    s=sorted(glob.glob('/tmp/pp*.png'))[-1]; im=Image.open(s).convert('L'); im=im.resize((920,round(im.height*920/im.width)),Image.LANCZOS); im.save(f'{O}{k}-{q}.webp',quality=42,method=6); os.remove(s)
    t=subprocess.run(['pdftotext','-layout','-f',str(p),'-l',str(p),U+f,'-'],capture_output=True,text=True).stdout.replace('\f','')
    t='\n'.join(l.rstrip() for l in t.split('\n') if l.strip() and 'Digitally' not in l and not __import__('re').match(r'^[\s_]+\d*$',l)); open(f'{O}{k}-{q}.txt','w').write(t); print(k,q,im.size,os.path.getsize(f'{O}{k}-{q}.webp')//1024,'KB')
