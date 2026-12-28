#!/usr/bin/env bash
# Makes a copy of the site that opens without an account, for the simulator only. It uses the law files of 25 December 2026,
# from before the library was locked, which are already public in this repository's history. usage: site.sh FOLDER
set -euo pipefail
O=$(git rev-parse 134cff5); mkdir -p "$1"
git archive HEAD index.html app.js style.css supabase.js fonts icons lang shots proof vendor reader | tar x -C "$1"
git archive "$O" data | tar x -C "$1"
python3 - "$1" <<'P'
import re, sys, zlib, pathlib
d = pathlib.Path(sys.argv[1]); a = d / 'app.js'
s, n = re.subn(r'(?m)^const SITE = .*$', 'const SITE = {"supabaseUrl":"","supabaseKey":"","lock":false,"v":"test","lv":"test"};', a.read_text('utf-8')); assert n == 1
# two made-up matters in the desk, with coming dates
seed = '''localStorage.setItem('vakiliq-desk', JSON.stringify({ matters: [[4, 'State v. Sample', 'Magistrate Court, Mysuru', 'CC 202/2026'], [11, 'Model Traders v. Specimen', 'Commercial Court, Bengaluru', 'COM OS 303/2026']].map(([d, name, court, no]) => ({ name, court, no, next: new Date(Date.now() + d * 864e5).toISOString().slice(0, 10) })) }));\n'''
# a page with one button that calls the AI address, to test the question before it. This server answers 501 to every POST.
ai = '''\nV['case-study'] = async () => { page('Case study', '<div class="wrap body"><h1 tabindex="-1">Case study</h1><button class="btn" id="tai">Prepare the brief</button><p id="tan"></p></div>'); $('#tai').onclick = async () => { $('#tan').textContent = ''; $('#tan').textContent = 'Answer ' + (await fetch('functions/v1/ai-help', { method: 'POST', body: '{}' })).status; }; };\n'''
a.write_text(seed + s + ai, 'utf-8')
(d / 'data/official.bin').write_bytes(zlib.compress(b'{"c":{},"s":[],"f":[],"n":[],"o":[],"m":[],"cert":{}}'))
P
