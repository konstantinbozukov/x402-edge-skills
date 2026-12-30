#!/usr/bin/env python3
"""Validate plugin.json and mcp.json files against agent-plugins.org JSON Schemas."""

from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

try:
    import jsonschema
except ImportError:
    import subprocess

    subprocess.check_call(
        [sys.executable, "-m", "pip", "install", "-q", "--user", "jsonschema"],
        env={**dict(__import__("os").environ), "PIP_BREAK_SYSTEM_PACKAGES": "1"},
    )
    import jsonschema

SPEC = "1.0.0"
SCHEMAS = {
    "plugin": f"https://agent-plugins.org/schemas/{SPEC}/plugin.schema.json",
    "mcp": f"https://agent-plugins.org/schemas/{SPEC}/mcp.schema.json",
}


def load_url(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=30) as resp:
        return json.loads(resp.read().decode())


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent)
    plugin_schema = load_url(SCHEMAS["plugin"])
    mcp_schema = load_url(SCHEMAS["mcp"])
    failures: list[str] = []

    for path in sorted(root.glob("plugins/*/plugin.json")):
        data = json.loads(path.read_text())
        try:
            jsonschema.validate(data, plugin_schema)
            print(f"OK plugin schema: {path.relative_to(root)}")
        except jsonschema.ValidationError as exc:
            failures.append(f"{path}: {exc.message}")

    for path in sorted(root.glob("plugins/*/mcp.json")):
        data = json.loads(path.read_text())
        try:
            jsonschema.validate(data, mcp_schema)
            print(f"OK mcp schema: {path.relative_to(root)}")
        except jsonschema.ValidationError as exc:
            failures.append(f"{path}: {exc.message}")

    for name in ("marketplace.json",):
        for path in (root / ".claude-plugin" / name, root / ".cursor-plugin" / name):
            if path.is_file():
                json.loads(path.read_text())
                print(f"OK JSON parse: {path.relative_to(root)} (no published marketplace schema URL)")

    if failures:
        print("\nJSON Schema validation FAILED:")
        for f in failures:
            print(f"  ✗ {f}")
        return 1
    print("\nJSON Schema validation PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())