#!/bin/bash
cd "$(dirname "$0")"

# Use rsvg-convert or qlmanage to convert SVG to PNG
# Try rsvg-convert first (brew install librsvg)
if command -v rsvg-convert &> /dev/null; then
  rsvg-convert -w 32 -h 32 icon.svg -o 32x32.png
  rsvg-convert -w 64 -h 64 icon.svg -o 32x32@2x.png
  rsvg-convert -w 128 -h 128 icon.svg -o 128x128.png
  rsvg-convert -w 256 -h 256 icon.svg -o 128x128@2x.png
  rsvg-convert -w 512 -h 512 icon.svg -o icon.png
  rsvg-convert -w 1024 -h 1024 icon.svg -o icon@2x.png
  echo "Icons generated with rsvg-convert"
else
  echo "Install librsvg: brew install librsvg"
fi
