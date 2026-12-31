# OpenCode configuration

OpenCode loads MCP from **`opencode.json` in the project directory you run commands from** — not the monorepo root unless you copy this folder there.

## Which CLI package?

| Package | Version tested | Install (current docs) | MCP config shape |
|---------|----------------|------------------------|------------------|
| **`@opencode/cli@2.7.0`** | 2.7.0 | `npm install -g @opencode/cli` ([opencode.ai](https://opencode.ai/docs/)) | `mcp.servers` (see [opencode.v2.json](opencode.v2.json)) |
| **`opencode-ai`** | 1.19.6 | legacy npm meta-package; still resolves to OpenCode 1.x | server names **directly under `mcp`** (see [opencode.json](opencode.json)) |

The default **[opencode.json](opencode.json)** uses the **v1.19 flat `mcp`** layout so `opencode-ai@1.19.6` sees all three remote shops. **`opencode.v2.json`** is the same servers/agents/commands in **`mcp.servers`** form for `@opencode/cli` 2.x — copy/rename to `opencode.json` if you only use v2.

Remote MCP URLs use `?ref=opencode`. Shop OpenAPI:

- https://vouch.edge.report/openapi.json?ref=opencode
- https://pathmint.edge.report/openapi.json?ref=opencode
- https://signals.edge.report/openapi.json?ref=opencode

## Adopt in a project (non-destructive)

```bash
mkdir -p my-project/.opencode/commands my-project/.opencode/agents
cp integrations/opencode/opencode.json my-project/opencode.json
cp integrations/opencode/.opencode/commands/*.md my-project/.opencode/commands/
cp integrations/opencode/.opencode/agents/*.md my-project/.opencode/agents/
```

If `my-project/opencode.json` already exists, merge the `mcp`, `agents`, and `commands` sections manually — do not overwrite.

## Verify MCP (run from `my-project/`, not repo root)

```bash
cd my-project
opencode debug config          # v1.19: should list vouch, pathmint, edge-signals under mcp
opencode mcp list              # may show "No MCP servers" for a few seconds while the background service starts; retry
```

For **`@opencode/cli` 2.7.0** only:

```bash
cd my-project
opencode --standalone debug config   # merged config shows mcp.servers (v2 normalizes flat mcp too)
```

CLI setup (writes project `opencode.json` — merge carefully if you already have one):

```bash
cd my-project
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

In **opencode.json**, `check-before-pay` is a local server with `"enabled": false` (v1). In **opencode.v2.json** it uses `"disabled": true`. Enable only after the user opts in and sets optional env vars. Without `X402_PAYER_PRIVATE_KEY`, tools return `payment_required` only.

Contact: hello@edge.report