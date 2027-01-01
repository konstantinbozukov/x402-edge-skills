#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
LOG="$ROOT/scripts/.test-output.txt"
exec > >(tee "$LOG") 2>&1

echo "========== $(date -u +%Y-%m-%dT%H:%M:%SZ) plugin marketplace tests =========="
echo
echo "--- python3 scripts/validate.py ---"
python3 scripts/validate.py "$ROOT"
echo
echo "--- python3 scripts/validate-json-schema.py ---"
python3 scripts/validate-json-schema.py "$ROOT"
echo
echo "--- python3 scripts/validate-integrations.py ---"
python3 scripts/validate-integrations.py "$ROOT"
echo
if command -v claude >/dev/null 2>&1; then
  echo "--- claude plugin validate . ---"
  claude plugin validate "$ROOT" || true
else
  echo "--- claude plugin validate . (skipped: claude CLI not installed) ---"
  if npm i -g @anthropic-ai/claude-code 2>/dev/null; then
    echo "Installed @anthropic-ai/claude-code; retrying..."
    claude plugin validate "$ROOT" || true
  fi
fi
echo
echo "--- scripts/test-remote-mcp.sh ---"
bash "$ROOT/scripts/test-remote-mcp.sh" "$ROOT"
echo
echo "--- scripts/test-check-before-pay.sh ---"
bash "$ROOT/scripts/test-check-before-pay.sh"
echo
echo "All scripted tests finished. Full log: $LOG"