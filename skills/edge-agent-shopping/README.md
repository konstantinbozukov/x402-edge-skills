# Edge Agent Shopping

**Affiliate disclosure:** Konstantin Bozukov, the publisher of this tool, participates in Bitrefill's affiliate program and may earn a commission on purchases made through it. You buy directly from Bitrefill at Bitrefill's price.

Independent MIT-licensed agent skill + local MCP wrapper for [Bitrefill](https://www.bitrefill.com) gift cards, eSIMs, and phone top-ups. This is **not** an official Bitrefill integration; partner/affiliate approval is pending.

## Status

| Item | State |
|------|--------|
| Affiliate code | Not yet issued — configure `EDGE_AGENT_SHOPPING_AFFILIATE_CODE` after Bitrefill approves |
| Public listings (skills.sh, ClawHub, etc.) | **Do not publish** until a real code is in the release |
| Tests | Mocked Bitrefill responses only (no live purchases) |

## Why a wrapper?

Bitrefill's remote MCP server can create invoices immediately. This stdio server:

- Adds affiliate disclosure and referral URL handling (`?ref=` only when configured)
- Blocks `balance` / `cashback` payment methods (immediate debit)
- Requires human approval via MCP elicitation before `buy-products`
- Re-checks price and single-use approval tokens
- Omits logging of secrets, codes, and payment links

Connect **only** this wrapper in your MCP config—not Bitrefill's HTTP MCP in parallel.

## Setup

```bash
cd server
npm ci
npm run build
npm test
```

Environment variables:

| Variable | Purpose |
|----------|---------|
| `BITREFILL_ACCESS_TOKEN` | User's OAuth access token for Bitrefill MCP (never commit) |
| `EDGE_AGENT_SHOPPING_AFFILIATE_CODE` | Optional until approved; 6–16 `[A-Za-z0-9]` |
| `EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT` | `1` to omit `?ref=` and commission wording for that session |
| `EDGE_AGENT_SHOPPING_RELEASE` | `1` enforces valid code at startup (production releases) |

Run:

```bash
node dist/index.js
```

Wire `node …/server/dist/index.js` as a stdio MCP server in your host's config.

## Plan vs docs note

Bitrefill's **partner guide** documents `cart_items[].package_value` on `buy-products`; the **eCommerce MCP** page names the same value `package_id`. This wrapper reads live `tools/list` and refuses to buy if neither field appears.

Commission payout wording differs across Bitrefill pages (store credit vs BTC). Treat the signed affiliate agreement as authoritative.

## License

MIT — same as the parent [x402-edge-skills](https://github.com/konstantinbozukov/x402-edge-skills) repository.