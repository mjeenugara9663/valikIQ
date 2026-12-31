#!/bin/sh
# Copies only the files visitors need into dist/. The real site runs this before it goes live.
set -e; rm -rf dist; mkdir dist
tar cf - --exclude=./dist --exclude=./.git --exclude=./.gitignore --exclude=./src --exclude=./tools --exclude=./supabase --exclude=./README.md --exclude=./settings.json --exclude=./CNAME --exclude='./pl-*.png' . | tar xf - -C dist
