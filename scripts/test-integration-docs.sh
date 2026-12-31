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

MOCK_OPENAI_PORT="${GOOSE_MOCK_OPENAI_PORT:-18081}"
MOCK_OPENAI_PID=""
GOOSE_MOCK_HOME=""
SAVED_HOME=""

cleanup_mock() {
  if [[ -n "$MOCK_OPENAI_PID" ]]; then
    kill "$MOCK_OPENAI_PID" 2>/dev/null || true
    wait "$MOCK_OPENAI_PID" 2>/dev/null || true
    MOCK_OPENAI_PID=""
  fi
  if [[ -n "$GOOSE_MOCK_HOME" && -d "$GOOSE_MOCK_HOME" ]]; then
    rm -rf "$GOOSE_MOCK_HOME"
    GOOSE_MOCK_HOME=""
  fi
}
trap cleanup_mock EXIT

start_mock_openai() {
  if curl -fsS -o /dev/null -m 1 "http://127.0.0.1:${MOCK_OPENAI_PORT}/" 2>/dev/null; then
    return 0
  fi
  python3 "$ROOT/scripts/mock-openai-for-goose.py" "$MOCK_OPENAI_PORT" &
  MOCK_OPENAI_PID=$!
  for _ in $(seq 1 50); do
    if curl -fsS -o /dev/null -m 1 "http://127.0.0.1:${MOCK_OPENAI_PORT}/" 2>/dev/null; then
      return 0
    fi
    sleep 0.1
  done
  echo "mock OpenAI server failed to start on port ${MOCK_OPENAI_PORT}" >&2
  exit 1
}

ensure_goose_mock_provider() {
  if [[ -n "$GOOSE_MOCK_HOME" ]]; then
    return 0
  fi
  start_mock_openai
  GOOSE_MOCK_HOME=$(mktemp -d)
  mkdir -p "$GOOSE_MOCK_HOME/.config/goose"
  cat >"$GOOSE_MOCK_HOME/.config/goose/config.yaml" <<EOF
GOOSE_PROVIDER: openai
GOOSE_MODEL: gpt-4o-mini
extensions:
  developer:
    enabled: false
EOF
  export OPENAI_API_KEY=goose-integration-mock-key
  export OPENAI_HOST="http://127.0.0.1:${MOCK_OPENAI_PORT}"
  export OPENAI_BASE_PATH=v1/chat/completions
}

assert_goose_run_past_prompt() {
  local out="$1"
  if echo "$out" | grep -qi "provide values for the following required parameters"; then
    echo "$out"
    exit 1
  fi
  if echo "$out" | grep -qi "no text provided for prompt in headless mode"; then
    echo "$out"
    exit 1
  fi
  if ! echo "$out" | grep -qi "Parameters used to load this recipe"; then
    echo "goose run did not apply --params:" >&2
    echo "$out"
    exit 1
  fi
  if ! echo "$out" | grep -qi "goose is ready"; then
    echo "goose run did not reach headless session (prompt handling):" >&2
    echo "$out"
    exit 1
  fi
}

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
  if [[ "$line" == *"goose run"* ]]; then
    ensure_goose_mock_provider
    if [[ -z "$SAVED_HOME" ]]; then
      SAVED_HOME="${HOME:-}"
    fi
    HOME="$GOOSE_MOCK_HOME"
    cmd="${line/goose /"$GOOSE" }"
    set +e
    out=$(eval "$cmd" 2>&1)
    code=$?
    set -e
    assert_goose_run_past_prompt "$out"
    if [[ $code -ne 0 ]]; then
      echo "$out" | grep -qi "no provider configured" && { echo "$out"; exit 1; }
    fi
    HOME="$SAVED_HOME"
  else
    if [[ -n "$SAVED_HOME" ]]; then
      HOME="$SAVED_HOME"
    fi
    cmd="${line/goose /"$GOOSE" }"
    set +e
    out=$(eval "$cmd" 2>&1)
    code=$?
    set -e
    if [[ $code -ne 0 ]]; then
      echo "$out"
      exit 1
    fi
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