#!/bin/bash
cd "$(dirname "$0")/.." && source tests/setup.sh && npm run -s migrate >/dev/null && node --test --test-reporter=spec tests/providers.test.js
