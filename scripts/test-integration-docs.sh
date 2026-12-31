#!/usr/bin/env bash
# Run documented goose and OpenCode examples (pinned client versions).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

GOOSE="${GOOSE_BIN:-}"
if [[ -z "$GOOSE" || ! -x "$GOOSE" ]]; then
  GOOSE_DIR="${GOOSE_DIR:-/tmp/goose-1.64.0}"
  if [[ ! -x "$GOOSE_DIR/goose" ]]; then
    mkdir -p "$GOOSE_DIR"
    curl -fsSL -o "$GOOSE_DIR/goose.tgz" \
      "https://github.com/block/goose/releases/download/v1.64.0/goose-x86_64-unknown-linux-gnu.tar.gz"
    tar -xzf "$GOOSE_DIR/goose.tgz" -C "$GOOSE_DIR"
    chmod +x "$GOOSE_DIR"/goose 2>/dev/null || true
    [[ -x "$GOOSE_DIR/goose" ]] || chmod +x "$GOOSE_DIR"/goose-x86_64-unknown-linux-gnu 2>/dev/null || true
    if [[ -x "$GOOSE_DIR/goose-x86_64-unknown-linux-gnu" ]]; then
      ln -sf goose-x86_64-unknown-linux-gnu "$GOOSE_DIR/goose"
    fi
  fi
  GOOSE="$GOOSE_DIR/goose"
fi
export GOOSE

run_goose_from_readme() {
  local file="$1"
  local pending=""
  while IFS= read -r raw; do
    local line="${raw#"${raw%%[![:space:]]*}"}"
    local line="${line%"${line##*[![:space:]]}"}"
    if [[ "$line" == *\\ ]]; then
      pending+="${line%\\} "
      continue
    fi
    if [[ -n "$pending" ]]; then
      line="$pending$line"
      pending=""
    fi
    [[ "$line" =~ ^goose ]] || continue
    echo ">>> $line"
    cmd="${line/goose /"$GOOSE" }"
    set +e
    out=$(eval "$cmd" 2>&1)
    code=$?
    set -e
  if [[ "$line" == *"goose run"* ]]; then
    if echo "$out" | grep -qi "provide values for the following required parameters"; then
      echo "$out"
      exit 1
    fi
    if [[ $code -ne 0 ]]; then
      echo "$out" | grep -qi "no provider configured" || { echo "$out"; exit 1; }
    fi
  elif [[ $code -ne 0 ]]; then
    echo "$out"
    exit 1
  fi
  done < <(awk '/^```bash$/{f=1;next} /^```$/{f=0;next} f' "$file")
}

echo "=== goose 1.64.0 doc commands ==="
"$GOOSE" --version
run_goose_from_readme integrations/goose/README.md
run_goose_from_readme README.md

echo "=== opencode-ai@1.19.6 (flat opencode.json) ==="
OC_TMP=$(mktemp -d)
OC_HOME=$(mktemp -d)
cp integrations/opencode/opencode.json "$OC_TMP/opencode.json"
cp -r integrations/opencode/.opencode "$OC_TMP/"
(
  export HOME="$OC_HOME"
  cd "$OC_TMP"
  npx -y opencode-ai@1.19.6 mcp list
)

echo "=== opencode-ai@1.19.6 debug config (agents/commands) ==="
OC_DBG_TMP=$(mktemp -d)
OC_DBG_HOME=$(mktemp -d)
cp integrations/opencode/opencode.json "$OC_DBG_TMP/opencode.json"
cp -r integrations/opencode/.opencode "$OC_DBG_TMP/"
(
  export HOME="$OC_DBG_HOME"
  cd "$OC_DBG_TMP"
  npx -y opencode-ai@1.19.6 debug config | python3 -c "
import json, sys
d = json.load(sys.stdin)
agents = set((d.get('agent') or d.get('agents') or {}).keys())
cmds = set((d.get('command') or d.get('commands') or {}).keys())
for a in ('vouch-screener', 'x402-vetter'):
    assert a in agents, a
for c in ('vouch-package', 'vet-x402'):
    assert c in cmds, c
print('OK agents', sorted(agents), 'commands', sorted(cmds))
"
)

echo "=== @opencode/cli@2.7.0 (v2/opencode.json) ==="
OC2_TMP=$(mktemp -d)
OC2_HOME=$(mktemp -d)
cp integrations/opencode/v2/opencode.json "$OC2_TMP/opencode.json"
cp -r integrations/opencode/.opencode "$OC2_TMP/"
(
  export HOME="$OC2_HOME"
  cd "$OC2_TMP"
  npx -y @opencode/cli@2.7.0 --standalone debug config | python3 -c "
import json, sys
docs = json.load(sys.stdin)
merged = {}
for doc in docs:
    if doc.get('type') != 'document':
        continue
    m = (doc.get('info') or {}).get('mcp') or {}
    merged.update(m.get('servers') or {})
for n in ('vouch', 'pathmint', 'edge-signals'):
    assert n in merged, f'missing {n}'
print('OK', sorted(merged.keys()))
"
)

echo "PASS integration doc commands"