# OpenCode configuration

Copy or merge [opencode.json](opencode.json) into your project root, or symlink:

```bash
ln -sf integrations/opencode/opencode.json opencode.json
cp -R integrations/opencode/.opencode .opencode
```

Remote MCP servers use `?ref=opencode`. Docs: [OpenCode MCP](https://opencode.ai/docs/mcp-servers/), [agents](https://opencode.ai/docs/agents/), [commands](https://opencode.ai/docs/commands/).

## CLI setup

```bash
opencode mcp add vouch --url https://vouch.edge.report/mcp?ref=opencode
opencode mcp add pathmint --url https://pathmint.edge.report/mcp?ref=opencode
opencode mcp add edge-signals --url https://signals.edge.report/mcp?ref=opencode
opencode mcp list
```

## Commands and agents

| Slash command | Agent | Purpose |
|---------------|-------|---------|
| `/vouch-package` | `vouch-screener` | Vouch npm/PyPI screen before install |
| `/vet-x402` | `x402-vetter` | Pathmint + Edge Signals before USDC pay |

Markdown sources live under `.opencode/commands/` and `.opencode/agents/`.

## check-before-pay (optional)

`check-before-pay` is present in `opencode.json` with `"disabled": true`. Enable only after the user opts in and sets optional env vars (`CHECK_BEFORE_PAY_MAX_SPEND_USDC`, `X402_PAYER_PRIVATE_KEY`). Without a payer key, tools return `payment_required` only.

Contact: hello@edge.report