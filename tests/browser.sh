#!/bin/bash
# Screens test in a real browser on a throw-away database
cd "$(dirname "$0")/.." && source tests/setup.sh && npm run -s migrate >/dev/null && node tests/browser.mjs
