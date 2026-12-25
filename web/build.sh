#!/bin/bash
# Rebuilds the homepage into ../public. Needs: npm install (here). Pictures and 3D models are only remade when asked: bash build.sh models
set -e; cd "$(dirname "$0")"; [ "$1" = models ] && python3 tools/sculpt.py
npx esbuild src/main.js --bundle --minify --target=es2021 --outfile=../public/assets/main.js --log-level=error
npx esbuild src/scene-entry.js --bundle --minify --target=es2021 --outfile=../public/assets/scene.js --log-level=error
cp src/style.css ../public/assets/; cp src/index.html src/sw.js src/manifest.webmanifest src/robots.txt ../public/
