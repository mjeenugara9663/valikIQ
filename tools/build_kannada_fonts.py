"""Packs the glyph tables of old Kannada fonts into src/kannada-tables.js.
Tables: https://github.com/openkannada/legacy-encodings, folder tables/json (MIT or Apache-2.0).
Usage: python3 -I tools/build_kannada_fonts.py PATH/legacy-encodings"""
import json,sys
KIND={'letter':'l','base':'b','sign':'s','ottu':'o','arka':'r','mod':'m','nukta':'n','aspirate':'h','literal':'t','ignore':'i'}
root=sys.argv[1]; out={}
for k in ('nudi','akruti','shree-lipi','nudi-b','kan-eng'):
    d=json.load(open(f'{root}/tables/json/{k}.json',encoding='utf8'))
    # codes, kind (a capital when the table marks a preference, which matters only for subscripts), value
    out[k]=[[''.join(e['codes']),KIND[e['kind']].upper() if 'prefer' in e else KIND[e['kind']],e.get('value','')] for e in d['entries']]
src=json.load(open(f'{root}/tables/SOURCE.json'))
js=json.dumps(out,ensure_ascii=False,separators=(',',':'))
open('src/kannada-tables.js','w',encoding='utf8').write(f'''/* Made by tools/build_kannada_fonts.py. Which shape each code draws in the old Kannada fonts: Nudi and Baraha, Akruti, Shree-Lipi, Nudi B-Akshara, Kan-Eng.
   Copyright (c) 2026 The Open Kannada Authors, MIT licence, see fonts/LICENSES.txt. Source commit {src["commit"]}. */
const OLDKN = {js};
''')
print({k:len(v) for k,v in out.items()})
