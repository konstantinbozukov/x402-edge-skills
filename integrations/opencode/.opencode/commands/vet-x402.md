---
description: Vet an x402 seller URL before paying USDC on Base
agent: x402-vetter
---

Vet x402 seller **$ARGUMENTS** before I pay USDC.

1. Ask my **explicit consent** and a **per-task USDC spending cap**.
2. Use Pathmint MCP in order when budget allows: `ping_x402_before_pay` ($0.01), `listing_check_before_pay` ($0.02), `seller_payments` ($0.02), optional `pathmint_seller_vet` ($0.08).
3. If I name an ERC-20, use Edge Signals `token_verdict_before_buy` ($0.01) or `token_risk_before_buy` ($0.001).
4. **Never auto-pay.** MCP calls are free; only HTTP pay_url settlement spends USDC.
5. Mention `check-before-pay` local MCP only if I have enabled it and configured a payer — otherwise skip.

Summarize whether to proceed, hold, or abort. Not financial advice.