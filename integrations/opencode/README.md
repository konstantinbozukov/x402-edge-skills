# OpenCode configuration

OpenCode reads **`opencode.json` in the directory you run commands from**. This repository only ships templates — **copy or merge** them into **your project root** (the folder that will hold `opencode.json`). Do **not** run `opencode mcp list` from the root of `x402-edge-skills` unless you copied the config there.

Right after adding servers, **`opencode mcp list` can be empty for a few seconds** while the background service starts — wait and **retry** once.

## Which CLI package?

Most installs still use the legacy npm name **`opencode-ai`** (OpenCode 1.x). The site docs target **`@opencode/cli`** (2.x). Both are supported here.

| Package | Version tested | MCP config in this repo |
|---------|----------------|-------------------------|
| **`opencode-ai@1.19.6`** | 1.19.6 | **[opencode.json](opencode.json)** — servers directly under `mcp` (v1 layout). `mcp.servers` is **ignored** (shows `mcp: {}`). |
| **`@opencode/cli@2.7.0`** | 2.7.0 | **[v2/opencode.json](v2/opencode.json)** — `mcp.servers` layout. The v1 flat file also **normalizes** in v2 when you use `--standalone debug config`. |

Install:

```bash
npm install -g opencode-ai@1.19.6    # most common today
# or
npm install -g @opencode/cli         # current opencode.ai docs (2.7.0 tested)
```

Remote MCP URLs use `?ref=opencode`. Shop OpenAPI:

- https://vouch.edge.report/openapi.json?ref=opencode
- https://pathmint.edge.report/openapi.json?ref=opencode
- https://signals.edge.report/openapi.json?ref=opencode

## Adopt in your project (non-destructive)

```bash
PROJECT=path/to/my-project
mkdir -p "$PROJECT/.opencode/commands" "$PROJECT/.opencode/agents"

# opencode-ai 1.x (default)
cp integrations/opencode/opencode.json "$PROJECT/opencode.json"

# @opencode/cli 2.x only — copy v2 layout instead (or merge mcp.servers by hand)
# cp integrations/opencode/v2/opencode.json "$PROJECT/opencode.json"

cp integrations/opencode/.opencode/commands/*.md "$PROJECT/.opencode/commands/"
cp integrations/opencode/.opencode/agents/*.md "$PROJECT/.opencode/agents/"
```

If `$PROJECT/opencode.json` already exists, **merge** the `mcp`, `agents`, and `commands` sections — do not overwrite blindly.

## Verify (from `$PROJECT/`, not this repo)

```bash
cd "$PROJECT"
opencode mcp list
opencode debug config    # v1: flat mcp + merged agent/command from .opencode/
```

For **`@opencode/cli@2.7.0`** with the v2 file:

```bash
cd "$PROJECT"
opencode --standalone debug config
```

Optional CLI setup (writes `opencode.json` — merge carefully if you already copied ours):

```bash
cd "$PROJECT"
opencode mcp add vouch --url 'https://vouch.edge.report/mcp?ref=opencode'
opencode mcp add pathmint --url 'https://pathmint.edge.report/mcp?ref=opencode'
opencode mcp add edge-signals --url 'https://signals.edge.report/mcp?ref=opencode'
```

## Commands and agents

| Slash command | Agent | Purpose |
|---------------|-------|---------|
| `/vouch-package` | `vouch-screener` | Vouch npm/PyPI screen before install |
| `/vet-x402` | `x402-vetter` | Pathmint + Edge Signals before USDC pay |

Markdown sources: `.opencode/commands/` and `.opencode/agents/`.

## check-before-pay (optional)

**v1** [`opencode.json`](opencode.json): local server with `"enabled": false`.  
**v2** [`v2/opencode.json`](v2/opencode.json): `"disabled": true`.  

Enable only after the user opts in. Without `X402_PAYER_PRIVATE_KEY`, tools return `payment_required` only.

Contact: hello@edge.report