# x402 Edge Skills (Gemini CLI)

This extension connects Gemini CLI to three sister pay-per-call shops on [x402](https://www.x402.org/) (USDC on Base, chain `eip155:8453`). No API keys are required for discovery; paid HTTP routes return **HTTP 402** with an exact price.

| Shop | Base URL | MCP (streamable HTTP) |
|------|-----------|------------------------|
| **Vouch** | https://vouch.edge.report?ref=gemini-cli | `package_check` — npm/PyPI screening (**$0.005**/call). **Screening aid, not a guarantee.** |
| **Pathmint** | https://pathmint.edge.report?ref=gemini-cli | x402 seller checks (e.g. **$0.01** ping, **$0.02** listing-check, **$0.08** seller vet bundle). |
| **Edge Signals** | https://signals.edge.report?ref=gemini-cli | EVM agent data (e.g. **$0.001** gas, **$0.01** token verdict). |

Discovery:

- [Vouch llms.txt](https://vouch.edge.report/llms.txt?ref=gemini-cli)
- [Pathmint llms.txt](https://pathmint.edge.report/llms.txt?ref=gemini-cli)
- [Edge Signals llms.txt](https://signals.edge.report/llms.txt?ref=gemini-cli)

OpenAPI:

- [Vouch](https://vouch.edge.report/openapi.json?ref=gemini-cli)
- [Pathmint](https://pathmint.edge.report/openapi.json?ref=gemini-cli)
- [Edge Signals](https://signals.edge.report/openapi.json?ref=gemini-cli)

x402 manifests (append `?ref=gemini-cli` on shop URLs when linking):

- https://vouch.edge.report/.well-known/x402?ref=gemini-cli
- https://pathmint.edge.report/.well-known/x402?ref=gemini-cli
- https://signals.edge.report/.well-known/x402?ref=gemini-cli

## Payment rules (required)

1. **Explicit user consent** before any paid HTTP call or wallet spend. MCP `tools/call` on these servers is free and only returns `pay_url` + price.
2. **Spending cap** — agree a per-task USDC maximum with the user; never exceed it.
3. **Never auto-pay** — do not sign transactions unless the user has approved that specific amount.
4. Pay the exact amount from the live **402** response; catalog text can drift.
5. Do not paste private keys, wallet addresses from user data, or secrets into chats or logs.

## MCP behavior

Unpaid MCP calls (`initialize`, `tools/list`, tool invocations that return payment metadata) do not charge USDC. Paid work happens only when you `GET`/`POST` the `pay_url` with an x402 client.

## Optional: check-before-pay (local stdio)

For a bundled seller + token vetting flow, you may add the npm MCP server **manually** (not enabled in this extension by default):

```json
"check-before-pay": {
  "command": "npx",
  "args": ["-y", "@konstantinbozukov/check-before-pay@0.1.0", "check-before-pay-mcp"]
}
```

Without `X402_PAYER_PRIVATE_KEY`, tools return `payment_required` only — no wallet, no charges. Optional env:

- `CHECK_BEFORE_PAY_MAX_SPEND_USDC` — hard per-call ceiling (e.g. `0.10`).

Use a dedicated low-balance payer wallet only if the user explicitly opts in.

## Slash commands

- `/edge:vouch-package` — screen an npm or PyPI name before install.
- `/edge:vet-x402-seller` — Pathmint workflow before paying an x402 URL.
- `/edge:token-verdict` — Edge Signals graded token check before swap/treasury.
- `/edge:gas-check` — live gas snapshot before broadcasting a tx.

Contact: hello@edge.report