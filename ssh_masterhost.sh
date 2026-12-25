#!/usr/bin/env bash
# SSH to Masterhost VPS with passphrase-protected key + port knock
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST="vm733504.vps.masterhost.tech"
USER="root"
KEY="${SCRIPT_DIR}/masterhost.bin"
PASSPHRASE='topfijUf5!'
KNOCK_PORTS=(20001 30456 27890)

if [[ ! -f "$KEY" ]]; then
  echo "Key not found: $KEY" >&2
  exit 1
fi

if ! command -v knock >/dev/null || ! command -v expect >/dev/null; then
  echo "Need 'knock' and 'expect' installed (brew install knock expect)" >&2
  exit 1
fi

chmod 600 "$KEY" 2>/dev/null || true

echo "Knocking ${HOST}..."
knock -v "$HOST" "${KNOCK_PORTS[@]}"
sleep 1

eval "$(ssh-agent -s)" >/dev/null
cleanup() { kill "${SSH_AGENT_PID:-}" 2>/dev/null || true; }
trap cleanup EXIT

echo "Unlocking key..."
expect <<EOF >/dev/null
set timeout 15
spawn ssh-add {$KEY}
expect {
  -re "(?i)enter passphrase" {
    send -- {$PASSPHRASE}
    send "\r"
    exp_continue
  }
  eof
}
catch wait result
exit [lindex \$result 3]
EOF

echo "Connecting as ${USER}@${HOST}..."
ssh \
  -i "$KEY" \
  -o IdentitiesOnly=yes \
  -o StrictHostKeyChecking=accept-new \
  "${USER}@${HOST}"
