#!/usr/bin/env bash
# From a fresh clone copy, MCP initialize + tools/list; verify skill-listed tool names exist.
set -euo pipefail

REPO_ROOT="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
TMP="${TMPDIR:-/tmp}/x402-edge-skills-mcp-test-$$"
rm -rf "$TMP"
git clone --depth 1 "file://$REPO_ROOT" "$TMP/clone" 2>/dev/null || cp -a "$REPO_ROOT" "$TMP/clone"
cd "$TMP/clone"

mcp_tools() {
  local url="$1"
  curl -sS -X POST "$url" \
    -H "Content-Type: application/json" \
    -H "Accept: application/json, text/event-stream" \
    -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"plugin-test","version":"1.0"}}}' >/dev/null
  curl -sS -X POST "$url" \
    -H "Content-Type: application/json" \
    -H "Accept: application/json, text/event-stream" \
    -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
    | python3 -c 'import json,sys; d=json.load(sys.stdin); print("\n".join(t["name"] for t in d.get("result",{}).get("tools",[])))'
}

extract_tools_from_skill() {
  local skill="$1"
  python3 - "$skill" <<'PY'
import re, sys
text = open(sys.argv[1]).read()
block = text.split("## MCP", 1)[1] if "## MCP" in text else text
# Tool line(s) before next heading or "Calling a tool"
cut = re.split(r"\n(?:Calling a tool|Then fetch|## )", block, maxsplit=1)[0]
names = re.findall(r"`([a-z][a-z0-9_]*)`", cut)
skip = {"ok", "caution", "block", "npm", "pypi"}
seen, out = set(), []
for n in names:
    if n in skip or n in seen:
        continue
    seen.add(n)
    out.append(n)
print("\n".join(out))
PY
}

check_plugin() {
  local name="$1"
  local url="$2"
  local skill="$REPO_ROOT/plugins/$name/skills/$name/SKILL.md"
  [[ -f "$skill" ]] || skill="$TMP/clone/plugins/$name/skills/$name/SKILL.md"
  echo "=== $name ($url) ==="
  live=$(mcp_tools "$url" | sort -u)
  echo "Live MCP tools:"; echo "$live"
  expected=$(extract_tools_from_skill "$skill" | sort -u)
  echo "Skill-listed tools:"; echo "$expected"
  missing=$(comm -23 <(echo "$expected") <(echo "$live"))
  if [[ -n "$missing" ]]; then
    echo "MISSING on server: $missing"
    return 1
  fi
  echo "PASS: all skill-listed paid tools present on MCP server"
}

FAIL=0
check_plugin edge-signals "https://signals.edge.report/mcp?ref=agent-plugins" || FAIL=1
check_plugin pathmint "https://pathmint.edge.report/mcp?ref=agent-plugins" || FAIL=1
check_plugin vouch "https://vouch.edge.report/mcp?ref=agent-plugins" || FAIL=1
exit $FAIL