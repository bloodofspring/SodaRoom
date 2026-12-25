#!/usr/bin/env bash
# SSH to Masterhost VPS with key without passphrase + port knock
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST="vm733504.vps.masterhost.tech"
USER="root"
KEY="${SCRIPT_DIR}/masterhost_without_passphrase.bin"
KNOCK_PORTS=(20001 30456 27890)

if [[ ! -f "$KEY" ]]; then
  echo "Key not found: $KEY" >&2
  exit 1
fi

chmod 600 "$KEY" 2>/dev/null || true

echo "Knocking ${HOST}..."
knock -v "$HOST" "${KNOCK_PORTS[@]}"
sleep 1

echo "Connecting as ${USER}@${HOST}..."
exec ssh \
  -i "$KEY" \
  -o IdentitiesOnly=yes \
  -o StrictHostKeyChecking=accept-new \
  "${USER}@${HOST}"
