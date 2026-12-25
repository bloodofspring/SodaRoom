#!/usr/bin/env bash
# Optional cookbook: block committing likely secrets in staged diffs.
# NOT wired in default hooks.json — copy to hooks/ and register manually.
set -euo pipefail
PATTERN='(AKIA[0-9A-Z]{16}|-----BEGIN (RSA |OPENSSH )?PRIVATE KEY-----|api[_-]?key\s*[:=]\s*['\''\"][^'\''\"]{12,})'
if git diff --cached -U0 2>/dev/null | grep -Eiq "$PATTERN"; then
  echo "secret-guard: possible secret in staged diff — review before commit" >&2
  exit 1
fi
exit 0
