"""Turns the locked files in data/*.bin back into data/*.b64, so the site can be rebuilt without the original downloads.
Needs .library-key: the value in the database table private.library_key.   Usage: python3 tools/unpack.py"""
import base64,json,os,zlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
k=AESGCM(base64.b64decode(open('.library-key').read()))
def get(n):
    d=open(f'data/{n}.bin','rb').read(); return base64.b64encode(k.decrypt(d[:12],d[12:],n.encode())).decode()
out={n:get(n) for n in ['idx','state','sub','reg','official']+sorted(f[:-4] for f in os.listdir('data') if f.startswith('case') and f.endswith('.bin'))}
idx=json.loads(zlib.decompress(base64.b64decode(out['idx'])))
for n,q in (('acts','CA'),('supp','CW')): out[n]=''.join(get(f'{n}-{i}') for i in range(len(idx[q])))
for n,t in out.items(): open(f'data/{n}.b64','w').write(t); print(n,round(len(t)/1e6,2),'MB')
