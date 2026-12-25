#!/usr/bin/env bash
# Optional: scoped unit tests for changed files under app/src.
# NOT in default hooks.json. No Playwright here.
set -euo pipefail
ROOT="${CURSOR_PROJECT_DIR:-.}"
cd "$ROOT/app" 2>/dev/null || exit 0
yarn test --findRelatedTests --passWithNoTests 2>/dev/null || yarn test --passWithNoTests 2>/dev/null || true
exit 0
