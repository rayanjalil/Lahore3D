#!/bin/sh
# Rebuild the extra faces and hairstyles: style.sh <python> <raw dir>
cd "$(dirname "$0")/../.." && "$1" tools/people/style.py "$2" "$2/style" public/assets/people $3 | tail -2 && mkdir -p "$2/style/out" && node tools/people/lod.mjs "$2/style" "$2/style/out" | tail -1 && mv "$2/style/out/people.bin" public/assets/people/style.bin
