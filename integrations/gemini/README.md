# Gemini CLI extension

Install from this repository root (contains `gemini-extension.json`):

```bash
gemini extensions install https://github.com/konstantinbozukov/x402-edge-skills
```

Local development (immediate reload via symlink):

```bash
git clone https://github.com/konstantinbozukov/x402-edge-skills.git
gemini extensions link /path/to/x402-edge-skills
```

Restart Gemini CLI after install. List extensions: `gemini extensions list` or `/extensions list` inside the CLI.

## What you get

- **Context** — `GEMINI.md` (payment consent, caps, shop prices, optional check-before-pay).
- **MCP** — Vouch, Pathmint, and Edge Signals remote streamable HTTP servers with `?ref=gemini-cli`.
- **Commands** — `/edge:vouch-package`, `/edge:vet-x402-seller`, `/edge:token-verdict`, `/edge:gas-check`.

Official extension docs: [Gemini CLI extensions](https://geminicli.com/docs/extensions/reference/).

## Optional check-before-pay

Not loaded by default. Add under `mcpServers` in your user `~/.gemini/settings.json` only if the user opts in — see `GEMINI.md`.