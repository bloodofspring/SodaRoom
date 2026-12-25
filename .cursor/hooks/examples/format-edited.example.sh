#!/usr/bin/env bash
# Optional: format/lint edited JS/TS under app/ after save.
# NOT in default hooks.json. Requires yarn scripts in app/.
set -euo pipefail
ROOT="${CURSOR_PROJECT_DIR:-.}"
cd "$ROOT/app" 2>/dev/null || cd "$ROOT"
# Prefer project scripts; adjust names to match package.json
if command -v yarn >/dev/null 2>&1; then
  yarn lint:js --fix 2>/dev/null || yarn eslint --fix . 2>/dev/null || true
fi
exit 0
