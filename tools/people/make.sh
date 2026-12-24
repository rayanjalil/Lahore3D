#!/bin/sh
# Rebuild the people pack: make.sh <python> <raw dir> [body ...]
cd "$(dirname "$0")/../.." && "$1" tools/people/build.py "$2" "$2/people" $3 $4 $5 $6 $7 | cut -c1-60 | tail -3 && node tools/people/lod.mjs "$2/people" public/assets/people | tail -1
