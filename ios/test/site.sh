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
a.write_text(s, 'utf-8')
(d / 'data/official.bin').write_bytes(zlib.compress(b'{"c":{},"s":[],"f":[],"n":[],"o":[],"m":[],"cert":{}}'))
P
