---
description: Screen an npm or PyPI package with Vouch before install ($0.005)
agent: vouch-screener
---

Screen dependency **$ARGUMENTS** with Vouch (`package_check` MCP → pay_url $0.005).

1. Confirm ecosystem (`npm` or `pypi`) and exact package name with me if unclear.
2. Ask for **explicit approval** and a **USDC spending cap** before any paid HTTP call.
3. Vouch is a **screening aid, not a guarantee** — explain `ok` | `caution` | `block` and reason codes.

Do not run `npm install` / `pip install` until I confirm after seeing the verdict plan.