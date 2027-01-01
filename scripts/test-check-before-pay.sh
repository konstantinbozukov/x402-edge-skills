#!/usr/bin/env bash
# Fresh npx cache: MCP tools/list; then vitest paid-flow against fake x402 shop (edge-signals-kits).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
export NPM_CONFIG_CACHE="${TMPDIR:-/tmp}/cbp-npm-cache-$$"
mkdir -p "$NPM_CONFIG_CACHE"
export NPM_CONFIG_CACHE

KITS_DIR="${TMPDIR:-/tmp}/edge-signals-kits-cbp-$$"
rm -rf "$KITS_DIR"
git clone --depth 1 'https://github.com/konstantinbozukov/edge-signals-kits.git' "$KITS_DIR"
CBP_INSTALL="$NPM_CONFIG_CACHE/cbp-install"
rm -rf "$CBP_INSTALL"
mkdir -p "$CBP_INSTALL"
(cd "$CBP_INSTALL" && npm init -y >/dev/null && npm install --silent "@konstantinbozukov/check-before-pay@0.1.0")
export CBP_MCP_SERVER="$CBP_INSTALL/node_modules/@konstantinbozukov/check-before-pay/dist/mcp-server.js"

echo "=== fresh npm cache install @konstantinbozukov/check-before-pay@0.1.0 ==="
test -f "$CBP_MCP_SERVER" && test -x "$CBP_INSTALL/node_modules/.bin/check-before-pay-mcp"
echo "PASS: package bin check-before-pay-mcp present (same as npx -y @konstantinbozukov/check-before-pay check-before-pay-mcp)"

cd "$KITS_DIR/check-before-pay"
npm install --silent

echo "=== check-before-pay MCP tools/list (package from fresh cache install) ==="
cp "$SCRIPT_DIR/list-cbp-mcp-tools.mjs" ./list-plugin-mcp-tools.mjs
node ./list-plugin-mcp-tools.mjs
rm -f ./list-plugin-mcp-tools.mjs

echo "=== check-before-pay npm test (fake x402 shop + OpenAPI fixtures) ==="
npm test
echo "PASS: check-before-pay test suite"