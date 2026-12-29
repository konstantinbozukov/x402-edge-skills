# x402 Edge Skills

Agent Skills that teach AI coding agents (Claude Code, Cursor, Codex, and other agents supported by the [`skills` CLI](https://github.com/vercel-labs/skills)) how to discover, call, and pay for two x402 shops. Both are paid per call in USDC on Base, with no API key or account.

| Skill | Shop | What it covers |
|---|---|---|
| [`edge-signals`](skills/edge-signals/SKILL.md) | [signals.edge.report](https://signals.edge.report) | Live EVM gas fees, token-risk / honeypot checks, graded token verdicts (single and batch), wallet balances, nonce and ERC20 balances, token prices, crypto news brief, Polymarket odds, Hyperliquid funding signals |
| [`pathmint`](skills/pathmint/SKILL.md) | [pathmint.edge.report](https://pathmint.edge.report) | Checks before paying an x402 seller: live/dead ping, listing vs live price check, seller payment history, CLEAR/CAUTION/ABORT clearance, live sellers for a job, Messari pay gate |

**Draft (not listed publicly):** [`edge-agent-shopping`](skills/edge-agent-shopping/SKILL.md) — independent Bitrefill gift card / eSIM / top-up helper with a local MCP wrapper, affiliate disclosure, and human purchase approval. Waiting on Bitrefill partner approval and an affiliate code before release listings.

## Install

With the `skills` CLI:

```bash
npx skills add konstantinbozukov/x402-edge-skills
```

Install one skill only:

```bash
npx skills add konstantinbozukov/x402-edge-skills --skill edge-signals
npx skills add konstantinbozukov/x402-edge-skills --skill pathmint
```

Manual install: copy the skill folder into your agent's skills directory.

| Agent | Project | User |
|---|---|---|
| Claude Code | `.claude/skills/<skill>/` | `~/.claude/skills/<skill>/` |
| Codex | `.agents/skills/<skill>/` | `~/.codex/skills/<skill>/` |
| Cursor | `.cursor/skills/<skill>/` or `.agents/skills/<skill>/` | `~/.cursor/skills/<skill>/` |

```bash
git clone https://github.com/konstantinbozukov/x402-edge-skills.git
mkdir -p ~/.claude/skills
cp -r x402-edge-skills/skills/edge-signals x402-edge-skills/skills/pathmint ~/.claude/skills/
```

## How payment works

Each paid route answers an unpaid request with HTTP 402 and a `PAYMENT-REQUIRED` header that states the exact price, asset (USDC on Base, `eip155:8453`) and payee. An x402 client signs the payment and retries with a `PAYMENT-SIGNATURE` header. Both shops also expose a remote MCP server (`/mcp`) whose tools return the paid URL and price for the matching route.

Paying needs a wallet with USDC on Base that your agent controls. Only pay within the spending limits you set.

## Layout

```
skills/
  edge-signals/SKILL.md
  pathmint/SKILL.md
  edge-agent-shopping/   # draft — see skills/edge-agent-shopping/README.md
```

## Discovery documents

- Edge Signals: [llms.txt](https://signals.edge.report/llms.txt), [catalog](https://signals.edge.report/v1/catalog), [OpenAPI](https://signals.edge.report/openapi.json), [x402 manifest](https://signals.edge.report/.well-known/x402)
- Pathmint: [llms.txt](https://pathmint.edge.report/llms.txt), [catalog](https://pathmint.edge.report/v1/catalog), [OpenAPI](https://pathmint.edge.report/openapi.json), [x402 manifest](https://pathmint.edge.report/.well-known/x402)

Other drop-in integrations (MCP config, LangChain, CrewAI, OpenAI Agents SDK, ElizaOS): [edge-signals-kits](https://github.com/konstantinbozukov/edge-signals-kits).

## Contact

hello@edge.report

## License

MIT
