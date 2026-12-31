# OpenCode configuration

OpenCode v2 uses **`mcp.servers`** (server names are not placed directly under `mcp`). See [OpenCode MCP docs](https://opencode.ai/docs/mcp-servers/).

## Adopt in a project (non-destructive)

If you already have `opencode.json`, merge the `mcp.servers`, `agents`, and `commands` blocks from [opencode.json](opencode.json) by hand or with a JSON merge tool. **Do not overwrite** an existing config.

For a **new** project or sandbox:

```bash
mkdir -p my-project/.opencode/{commands,agents}
cp integrations/opencode/opencode.json my-project/opencode.json
cp -R integrations/opencode/.opencode/. my-project/.opencode/
```

Remote MCP servers use `?ref=opencode`. Related docs: [agents](https://opencode.ai/docs/agents/), [commands](https://opencode.ai/docs/commands/).

Shop OpenAPI (optional):

- https://vouch.edge.report/openapi.json?ref=opencode
- https://pathmint.edge.report/openapi.json?ref=opencode
- https://signals.edge.report/openapi.json?ref=opencode

## CLI setup

From the directory that contains `opencode.json`:

```bash
opencode mcp add vouch --url 'https://vouch.edge.report/mcp?ref=opencode'
opencode mcp add pathmint --url 'https://pathmint.edge.report/mcp?ref=opencode'
opencode mcp add edge-signals --url 'https://signals.edge.report/mcp?ref=opencode'
opencode debug config
```

`opencode mcp list` may show an empty list in headless environments until the background service connects; `opencode debug config` confirms the merged `mcp.servers` entries.

## Commands and agents

| Slash command | Agent | Purpose |
|---------------|-------|---------|
| `/vouch-package` | `vouch-screener` | Vouch npm/PyPI screen before install |
| `/vet-x402` | `x402-vetter` | Pathmint + Edge Signals before USDC pay |

Markdown sources live under `.opencode/commands/` and `.opencode/agents/`.

## check-before-pay (optional)

`check-before-pay` is present in `opencode.json` with `"disabled": true`. Enable only after the user opts in and sets optional env vars (`CHECK_BEFORE_PAY_MAX_SPEND_USDC`, `X402_PAYER_PRIVATE_KEY`). Without a payer key, tools return `payment_required` only.

Contact: hello@edge.report