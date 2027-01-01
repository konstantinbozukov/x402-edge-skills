#!/usr/bin/env bash
# Run documented goose and OpenCode examples (pinned client versions).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

GOOSE_MOCK_MARKER="Integration test mock complete."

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

MOCK_OPENAI_PORT="${GOOSE_MOCK_OPENAI_PORT:-}"
MOCK_OPENAI_PID=""
GOOSE_TEST_ROOT=""
GOOSE_ENV_ACTIVE=0

SAVED_HOME="${HOME-}"
SAVED_XDG_CONFIG_HOME="${XDG_CONFIG_HOME-}"
SAVED_XDG_DATA_HOME="${XDG_DATA_HOME-}"
SAVED_XDG_STATE_HOME="${XDG_STATE_HOME-}"
SAVED_GOOSE_PROVIDER="${GOOSE_PROVIDER-}"
SAVED_GOOSE_MODEL="${GOOSE_MODEL-}"
SAVED_GOOSE_MODE="${GOOSE_MODE-}"
SAVED_OPENAI_API_KEY="${OPENAI_API_KEY-}"
SAVED_OPENAI_HOST="${OPENAI_HOST-}"
SAVED_OPENAI_BASE_PATH="${OPENAI_BASE_PATH-}"

cleanup_mock() {
  if [[ -n "$MOCK_OPENAI_PID" ]]; then
    kill "$MOCK_OPENAI_PID" 2>/dev/null || true
    wait "$MOCK_OPENAI_PID" 2>/dev/null || true
    MOCK_OPENAI_PID=""
  fi
  if [[ -n "$GOOSE_TEST_ROOT" && -d "$GOOSE_TEST_ROOT" ]]; then
    rm -rf "$GOOSE_TEST_ROOT"
    GOOSE_TEST_ROOT=""
  fi
  GOOSE_ENV_ACTIVE=0
}
trap cleanup_mock EXIT

pick_mock_port() {
  if [[ -n "$MOCK_OPENAI_PORT" ]]; then
    return 0
  fi
  local p
  for p in $(seq 19080 19180); do
    if ! (echo >/dev/tcp/127.0.0.1/"$p") 2>/dev/null; then
      MOCK_OPENAI_PORT=$p
      export MOCK_OPENAI_PORT
      return 0
    fi
  done
  echo "no free port for mock OpenAI server" >&2
  exit 1
}

start_mock_openai() {
  local extra_args=("${@}")
  pick_mock_port
  if [[ -n "$MOCK_OPENAI_PID" ]] && kill -0 "$MOCK_OPENAI_PID" 2>/dev/null; then
    return 0
  fi
  python3 "$ROOT/scripts/mock-openai-for-goose.py" "$MOCK_OPENAI_PORT" "${extra_args[@]}" &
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

write_goose_config() {
  local cfg_dir="$GOOSE_TEST_ROOT/.config/goose"
  mkdir -p "$cfg_dir"
  cat >"$cfg_dir/config.yaml" <<EOF
GOOSE_PROVIDER: openai
GOOSE_MODEL: gpt-4o-mini
GOOSE_MODE: auto
extensions:
  developer:
    enabled: false
EOF
}

goose_mock_env_activate() {
  if [[ "$GOOSE_ENV_ACTIVE" -eq 1 ]]; then
    return 0
  fi
  start_mock_openai
  GOOSE_TEST_ROOT=$(mktemp -d)
  mkdir -p "$GOOSE_TEST_ROOT/.config" "$GOOSE_TEST_ROOT/.local/share" "$GOOSE_TEST_ROOT/.local/state"
  write_goose_config

  export HOME="$GOOSE_TEST_ROOT"
  export XDG_CONFIG_HOME="$GOOSE_TEST_ROOT/.config"
  export XDG_DATA_HOME="$GOOSE_TEST_ROOT/.local/share"
  export XDG_STATE_HOME="$GOOSE_TEST_ROOT/.local/state"

  export GOOSE_PROVIDER=openai
  export GOOSE_MODEL=gpt-4o-mini
  export GOOSE_MODE=auto
  export OPENAI_API_KEY=goose-integration-mock-key
  export OPENAI_HOST="http://127.0.0.1:${MOCK_OPENAI_PORT}"
  export OPENAI_BASE_PATH=v1/chat/completions
  GOOSE_ENV_ACTIVE=1
}

goose_mock_env_deactivate() {
  export HOME="$SAVED_HOME"
  if [[ -n "$SAVED_XDG_CONFIG_HOME" ]]; then export XDG_CONFIG_HOME="$SAVED_XDG_CONFIG_HOME"; else unset XDG_CONFIG_HOME; fi
  if [[ -n "$SAVED_XDG_DATA_HOME" ]]; then export XDG_DATA_HOME="$SAVED_XDG_DATA_HOME"; else unset XDG_DATA_HOME; fi
  if [[ -n "$SAVED_XDG_STATE_HOME" ]]; then export XDG_STATE_HOME="$SAVED_XDG_STATE_HOME"; else unset XDG_STATE_HOME; fi
  if [[ -n "$SAVED_GOOSE_PROVIDER" ]]; then export GOOSE_PROVIDER="$SAVED_GOOSE_PROVIDER"; else unset GOOSE_PROVIDER; fi
  if [[ -n "$SAVED_GOOSE_MODEL" ]]; then export GOOSE_MODEL="$SAVED_GOOSE_MODEL"; else unset GOOSE_MODEL; fi
  if [[ -n "$SAVED_GOOSE_MODE" ]]; then export GOOSE_MODE="$SAVED_GOOSE_MODE"; else unset GOOSE_MODE; fi
  if [[ -n "$SAVED_OPENAI_API_KEY" ]]; then export OPENAI_API_KEY="$SAVED_OPENAI_API_KEY"; else unset OPENAI_API_KEY; fi
  if [[ -n "$SAVED_OPENAI_HOST" ]]; then export OPENAI_HOST="$SAVED_OPENAI_HOST"; else unset OPENAI_HOST; fi
  if [[ -n "$SAVED_OPENAI_BASE_PATH" ]]; then export OPENAI_BASE_PATH="$SAVED_OPENAI_BASE_PATH"; else unset OPENAI_BASE_PATH; fi
  GOOSE_ENV_ACTIVE=0
}

goose_failure_diagnostics() {
  echo "--- goose test failure diagnostics ---" >&2
  echo "HOME=${HOME-}" >&2
  echo "XDG_CONFIG_HOME=${XDG_CONFIG_HOME-}" >&2
  echo "XDG_DATA_HOME=${XDG_DATA_HOME-}" >&2
  echo "XDG_STATE_HOME=${XDG_STATE_HOME-}" >&2
  echo "GOOSE_PROVIDER=${GOOSE_PROVIDER-}" >&2
  echo "GOOSE_MODEL=${GOOSE_MODEL-}" >&2
  echo "GOOSE_MODE=${GOOSE_MODE-}" >&2
  echo "OPENAI_HOST=${OPENAI_HOST-}" >&2
  echo "OPENAI_BASE_PATH=${OPENAI_BASE_PATH-}" >&2
  echo "OPENAI_API_KEY set: $([[ -n ${OPENAI_API_KEY-} ]] && echo yes || echo no)" >&2
  local cfg="${XDG_CONFIG_HOME:-$HOME/.config}/goose/config.yaml"
  if [[ -f "$cfg" ]]; then
    echo "--- $cfg ---" >&2
    sed 's/^[A-Za-z0-9_]*KEY:.*/REDACTED_KEY: ***/' "$cfg" >&2 || cat "$cfg" >&2
  else
    echo "config missing: $cfg" >&2
  fi
  set +e
  "$GOOSE" info -v 2>&1 | sed -n '1,80p' >&2
  set -e
}

goose_run_eval_cmd() {
  local line="$1"
  local cmd="${line/goose /"$GOOSE" }"
  cmd="${cmd/run /run --no-profile --provider openai --model gpt-4o-mini -q }"
  eval "$cmd"
}

assert_goose_validate_output() {
  local out="$1"
  echo "$out" | grep -qi "recipe file is valid"
}

assert_goose_deeplink_output() {
  local out="$1"
  echo "$out" | grep -qi "deeplink"
}

assert_goose_run_success() {
  local out="$1" code="$2"
  if [[ "$code" -ne 0 ]]; then
    echo "goose run exited $code (expected 0):" >&2
    echo "$out" >&2
    goose_failure_diagnostics
    exit 1
  fi
  if echo "$out" | grep -qi "provide values for the following required parameters"; then
    echo "$out" >&2
    goose_failure_diagnostics
    exit 1
  fi
  if echo "$out" | grep -qi "no text provided for prompt in headless mode"; then
    echo "$out" >&2
    goose_failure_diagnostics
    exit 1
  fi
  if echo "$out" | grep -qi "no provider configured"; then
    echo "$out" >&2
    goose_failure_diagnostics
    exit 1
  fi
  if ! echo "$out" | grep -Fq "$GOOSE_MOCK_MARKER"; then
    echo "goose run stdout missing expected mock marker:" >&2
    echo "$out" >&2
    goose_failure_diagnostics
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
      goose_mock_env_activate
      set +e
      out=$(goose_run_eval_cmd "$line" 2>&1)
      code=$?
      set -e
      assert_goose_run_success "$out" "$code"
      goose_mock_env_deactivate
    else
      goose_mock_env_deactivate
      cmd="${line/goose /"$GOOSE" }"
      set +e
      out=$(eval "$cmd" 2>&1)
      code=$?
      set -e
      if [[ "$code" -ne 0 ]]; then
        echo "$out" >&2
        exit 1
      fi
      if [[ "$line" == *"recipe validate"* ]]; then
        assert_goose_validate_output "$out" || {
          echo "$out" >&2
          exit 1
        }
      elif [[ "$line" == *"recipe deeplink"* ]]; then
        assert_goose_deeplink_output "$out" || {
          echo "$out" >&2
          exit 1
        }
      fi
    fi
  done < <(awk '/^```bash$/{f=1;next} /^```$/{f=0;next} f' "$file")
}

# Expect a predicate to FAIL (used for negative self-tests).
expect_goose_check_failure() {
  local label="$1"
  shift
  set +e
  out=$("$@" 2>&1)
  code=$?
  set -e
  if [[ "$code" -eq 0 ]] && ! echo "$out" | grep -qiE "$GOOSE_NEGATIVE_FAIL_PATTERN"; then
    echo "negative self-test did not fail as expected: $label" >&2
    echo "$out" >&2
    exit 1
  fi
  echo "OK negative: $label"
}

run_goose_negative_self_tests() {
  echo "=== goose negative self-tests ==="
  GOOSE_NEGATIVE_FAIL_PATTERN="no text provided for prompt in headless mode|mock error mode|no provider configured"

  local neg_root neg_port neg_pid
  neg_root=$(mktemp -d)
  neg_port=$((MOCK_OPENAI_PORT + 1))
  python3 "$ROOT/scripts/mock-openai-for-goose.py" "$neg_port" &
  neg_pid=$!
  for _ in $(seq 1 30); do
    curl -fsS -o /dev/null -m 1 "http://127.0.0.1:${neg_port}/" 2>/dev/null && break
    sleep 0.1
  done

  local no_prompt_recipe="$neg_root/vouch-no-prompt.yaml"
  python3 -c "
import yaml
from pathlib import Path
data = yaml.safe_load(Path('$ROOT/integrations/goose/vouch-dependency-check.yaml').read_text())
data.pop('prompt', None)
Path('$no_prompt_recipe').write_text(yaml.dump(data, sort_keys=False, allow_unicode=True))
"

  expect_goose_check_failure "recipe without prompt" env \
    HOME="$neg_root" \
    XDG_CONFIG_HOME="$neg_root/.config" \
    XDG_DATA_HOME="$neg_root/.local/share" \
    XDG_STATE_HOME="$neg_root/.local/state" \
    GOOSE_PROVIDER=openai GOOSE_MODEL=gpt-4o-mini GOOSE_MODE=auto \
    OPENAI_API_KEY=mock OPENAI_HOST="http://127.0.0.1:${neg_port}" OPENAI_BASE_PATH=v1/chat/completions \
    bash -c "
      mkdir -p '$neg_root/.config/goose'
      printf '%s\n' 'GOOSE_PROVIDER: openai' 'GOOSE_MODEL: gpt-4o-mini' 'GOOSE_MODE: auto' > '$neg_root/.config/goose/config.yaml'
      $GOOSE run --no-profile --provider openai --model gpt-4o-mini -q \
        --recipe '$no_prompt_recipe' --params ecosystem=npm --params name=lodash
    "

  kill "$neg_pid" 2>/dev/null || true
  wait "$neg_pid" 2>/dev/null || true

  neg_port=$((MOCK_OPENAI_PORT + 2))
  python3 "$ROOT/scripts/mock-openai-for-goose.py" "$neg_port" --error &
  neg_pid=$!
  sleep 0.3

  expect_goose_check_failure "mock OpenAI HTTP 500" env \
    HOME="$neg_root" \
    XDG_CONFIG_HOME="$neg_root/.config" \
    XDG_DATA_HOME="$neg_root/.local/share" \
    XDG_STATE_HOME="$neg_root/.local/state" \
    GOOSE_PROVIDER=openai GOOSE_MODEL=gpt-4o-mini GOOSE_MODE=auto \
    OPENAI_API_KEY=mock OPENAI_HOST="http://127.0.0.1:${neg_port}" OPENAI_BASE_PATH=v1/chat/completions \
    bash -c "
      mkdir -p '$neg_root/.config/goose'
      printf '%s\n' 'GOOSE_PROVIDER: openai' 'GOOSE_MODEL: gpt-4o-mini' 'GOOSE_MODE: auto' > '$neg_root/.config/goose/config.yaml'
      $GOOSE run --no-profile --provider openai --model gpt-4o-mini -q \
        --recipe integrations/goose/vouch-dependency-check.yaml --params ecosystem=npm --params name=lodash
    "

  kill "$neg_pid" 2>/dev/null || true
  wait "$neg_pid" 2>/dev/null || true
  rm -rf "$neg_root"

  if (
    assert_goose_run_success "unexpected stdout without mock marker" 0
  ) 2>/dev/null; then
    echo "negative self-test failed: assert_goose_run_success accepted missing marker scenario" >&2
    exit 1
  fi
  echo "OK negative: assert rejects success when marker missing from output"
}

echo "=== goose 1.64.0 doc commands ==="
"$GOOSE" --version
run_goose_from_readme integrations/goose/README.md
run_goose_from_readme README.md
run_goose_negative_self_tests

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