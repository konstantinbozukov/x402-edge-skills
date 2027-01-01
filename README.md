# x402 Edge Skills

Agent Skills that teach AI coding agents (Claude Code, Cursor, Codex, and other agents supported by the [`skills` CLI](https://github.com/vercel-labs/skills)) how to discover, call, and pay for two x402 shops. Both are paid per call in USDC on Base, with no API key or account.

| Skill | Shop | What it covers |
|---|---|---|
| [`edge-signals`](skills/edge-signals/SKILL.md) | [signals.edge.report](https://signals.edge.report) | Live EVM gas fees, token-risk / honeypot checks, graded token verdicts (single and batch), wallet balances, nonce and ERC20 balances, token prices, crypto news brief, Polymarket odds, Hyperliquid funding signals |
| [`pathmint`](skills/pathmint/SKILL.md) | [pathmint.edge.report](https://pathmint.edge.report) | Checks before paying an x402 seller: live/dead ping, listing vs live price check, seller payment history, CLEAR/CAUTION/ABORT clearance, live sellers for a job, Messari pay gate |
| [`vouch`](skills/vouch/SKILL.md) | [vouch.edge.report](https://vouch.edge.report) | npm/PyPI package screening before install (`ok` \| `caution` \| `block`) |
| [`check-before-pay`](skills/check-before-pay/SKILL.md) | Pathmint + Edge Signals (via npm MCP) | Vet an x402 seller and an ERC-20 before spending USDC |

## Install as a plugin

This repository is an [Agent Plugins](https://agent-plugins.org) marketplace with four plugins under `plugins/` (`edge-signals`, `pathmint`, `vouch`, `check-before-pay`). Each bundles an Agent Skill and MCP config (remote streamable HTTP for the three shops; local stdio for check-before-pay).

### Claude Code

```bash
/plugin marketplace add konstantinbozukov/x402-edge-skills
/plugin install edge-signals@x402-edge-skills
/plugin install pathmint@x402-edge-skills
/plugin install vouch@x402-edge-skills
/plugin install check-before-pay@x402-edge-skills
```

Validate manifests locally: `python3 scripts/validate.py` and, if installed, `claude plugin validate .`

### Agent Plugins–compatible clients

Point the client at this repo (or a subdirectory under `plugins/<name>/`). Portable manifests live at `plugins/<name>/plugin.json`, skills at `plugins/<name>/skills/*/SKILL.md`, and MCP at `plugins/<name>/mcp.json`.

Root marketplaces: `.claude-plugin/marketplace.json` (Claude Code), `.cursor-plugin/marketplace.json` (Cursor), `.agents/plugins/marketplace.json` (Codex).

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
npx skills add konstantinbozukov/x402-edge-skills --skill vouch
npx skills add konstantinbozukov/x402-edge-skills --skill check-before-pay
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
.claude-plugin/marketplace.json
.cursor-plugin/marketplace.json
.agents/plugins/marketplace.json
plugins/
  edge-signals/   # plugin.json, mcp.json, skills/edge-signals/SKILL.md
  pathmint/
  vouch/
  check-before-pay/
skills/
  edge-signals/SKILL.md
  pathmint/SKILL.md
  vouch/SKILL.md
  check-before-pay/SKILL.md
  edge-agent-shopping/   # draft — see skills/edge-agent-shopping/README.md
gemini-extension.json
GEMINI.md
commands/edge/
integrations/
  gemini/
  goose/
  opencode/
scripts/
  validate.py
  validate-integrations.py
```

## Discovery documents

- Edge Signals: [llms.txt](https://signals.edge.report/llms.txt), [catalog](https://signals.edge.report/v1/catalog), [OpenAPI](https://signals.edge.report/openapi.json), [x402 manifest](https://signals.edge.report/.well-known/x402)
- Pathmint: [llms.txt](https://pathmint.edge.report/llms.txt), [catalog](https://pathmint.edge.report/v1/catalog), [OpenAPI](https://pathmint.edge.report/openapi.json), [x402 manifest](https://pathmint.edge.report/.well-known/x402)
- Vouch: [llms.txt](https://vouch.edge.report/llms.txt), [catalog](https://vouch.edge.report/v1/catalog), [OpenAPI](https://vouch.edge.report/openapi.json), [x402 manifest](https://vouch.edge.report/.well-known/x402)

Other drop-in integrations (MCP config, LangChain, CrewAI, OpenAI Agents SDK, ElizaOS): [edge-signals-kits](https://github.com/konstantinbozukov/edge-signals-kits).

## Gemini CLI extension

Install from the repository root (`gemini-extension.json`, context, slash commands, remote MCP with `?ref=gemini-cli`):

```bash
gemini extensions install https://github.com/konstantinbozukov/x402-edge-skills
```

Details: [integrations/gemini/README.md](integrations/gemini/README.md).

## goose recipes

```bash
goose recipe validate integrations/goose/vouch-dependency-check.yaml
goose run --recipe integrations/goose/vet-x402-payment.yaml \
  --params 'seller_url=https://signals.edge.report/v1/gas?ref=goose' \
  --params amount_usd=0.01 --params max_spend_usdc=0.15
```

Examples use **repeated `--params`** (goose 1.64.0). Details: [integrations/goose/README.md](integrations/goose/README.md).

## OpenCode

**Copy or merge** [integrations/opencode/](integrations/opencode/) into **your project root** (where `opencode.json` lives) and run OpenCode from that project — not from this repo. Default **[opencode.json](integrations/opencode/opencode.json)** is for **opencode-ai@1.19.6** (flat `mcp`); **[v2/opencode.json](integrations/opencode/v2/opencode.json)** for **@opencode/cli@2.7.0**. Retry `mcp list` once if servers were just added. Details: [integrations/opencode/README.md](integrations/opencode/README.md).

## Contact

hello@edge.report

## License

MIT
