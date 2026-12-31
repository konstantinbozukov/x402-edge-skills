# goose recipes

YAML recipes for [goose](https://goose-docs.ai/) that wire Pathmint, Vouch, and Edge Signals over remote streamable HTTP MCP (`?ref=goose`).

| Recipe | Purpose |
|--------|---------|
| [vouch-dependency-check.yaml](vouch-dependency-check.yaml) | Screen npm/PyPI with Vouch before install ($0.005/check). |
| [vet-x402-payment.yaml](vet-x402-payment.yaml) | Vet an x402 seller (Pathmint) and optional token (Edge Signals / optional check-before-pay stdio). |

## Run

From the **repository root** (or add this repo’s `integrations/goose` to `GOOSE_RECIPE_PATH`):

```bash
goose recipe validate integrations/goose/vouch-dependency-check.yaml
goose recipe validate integrations/goose/vet-x402-payment.yaml
goose run --recipe integrations/goose/vouch-dependency-check.yaml --params ecosystem=npm,name=lodash
goose run --recipe integrations/goose/vet-x402-payment.yaml --params seller_url=https://signals.edge.report/v1/gas?ref=goose,amount_usd=0.01,max_spend_usdc=0.15
```

Share a Desktop deeplink:

```bash
goose recipe deeplink integrations/goose/vouch-dependency-check.yaml --param ecosystem=npm --param name=lodash
```

Recipe reference: [goose recipe docs](https://goose-docs.ai/docs/guides/recipes/recipe-reference/).

## Payment

Recipes require **explicit user approval** and a **USDC spending cap** before paid HTTP calls. Vouch is a screening aid, not a guarantee. Contact: hello@edge.report