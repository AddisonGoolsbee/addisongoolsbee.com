#!/usr/bin/env bash
# sheet.sh <out.jpg> <tile width> <images...>  contact sheet with file names
out=$1; w=$2; shift 2
montage -label '%t' -pointsize 14 -geometry "${w}x+4+4" -tile 4x "$@" "$out"
