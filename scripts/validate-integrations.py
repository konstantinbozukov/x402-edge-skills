#!/usr/bin/env python3
"""Validate Gemini CLI, goose, and OpenCode integration artifacts in this repo."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

try:
    import yaml
except ImportError as exc:
    sys.exit(
        "validate-integrations.py requires PyYAML (pip install pyyaml or requirements-dev.txt)\n"
        f"Original error: {exc}"
    )

failures: list[str] = []
checks = 0

REF_PATTERNS = {
    "gemini-cli": re.compile(r"ref=gemini-cli\b"),
    "goose": re.compile(r"ref=goose\b"),
    "opencode": re.compile(r"ref=opencode\b"),
}

MCP_URL_RE = re.compile(r"https://(?:vouch|pathmint|signals)\.edge\.report/mcp\?ref=\w+")


def check(cond: bool, msg: str) -> None:
    global checks
    checks += 1
    if not cond:
        failures.append(msg)


def load_json(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text())
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{path}: invalid JSON ({exc})")
        return None


def validate_gemini(root: Path) -> list[str]:
    manifest = root / "gemini-extension.json"
    if not manifest.is_file():
        return []
    urls: list[str] = []
    data = load_json(manifest)
    if data is None:
        return urls
    check(data.get("name") == "x402-edge-skills", "gemini-extension.json: name must be x402-edge-skills")
    check(isinstance(data.get("version"), str) and data["version"], "gemini-extension.json: version required")
    ctx = root / (data.get("contextFileName") or "GEMINI.md")
    check(ctx.is_file(), f"gemini extension context file missing: {ctx.name}")
    servers = data.get("mcpServers", {})
    check(isinstance(servers, dict) and len(servers) >= 3, "gemini-extension.json: expected 3 mcpServers")
    for name, srv in servers.items():
        if not isinstance(srv, dict):
            failures.append(f"gemini mcpServers[{name}]: not an object")
            continue
        http_url = srv.get("httpUrl", "")
        check(
            isinstance(http_url, str) and REF_PATTERNS["gemini-cli"].search(http_url),
            f"gemini mcpServers[{name}]: httpUrl must use ?ref=gemini-cli ({http_url!r})",
        )
        check("check-before-pay" not in name.lower(), "gemini: check-before-pay must not be auto-enabled")
        if isinstance(http_url, str) and http_url.startswith("https://"):
            urls.append(http_url)
    cmd_dir = root / "commands" / "edge"
    if check(cmd_dir.is_dir(), "commands/edge/ directory required"):
        tomls = list(cmd_dir.glob("*.toml"))
        check(len(tomls) >= 4, f"commands/edge/: expected at least 4 slash commands, got {len(tomls)}")
        for tf in tomls:
            text = tf.read_text()
            check("prompt" in text, f"{tf}: missing prompt")
            check("spending cap" in text.lower() or "explicit" in text.lower(), f"{tf}: mention consent/cap")
    readme = root / "integrations" / "gemini" / "README.md"
    check(readme.is_file(), "integrations/gemini/README.md missing")
    if readme.is_file():
        body = readme.read_text()
        check(
            "gemini extensions install https://github.com/konstantinbozukov/x402-edge-skills" in body,
            "integrations/gemini/README.md: install command must match official example",
        )
    if ctx.is_file():
        for line in ctx.read_text().splitlines():
            if "edge.report" in line and "hello@edge.report" not in line:
                check(
                    "ref=gemini-cli" in line,
                    f"GEMINI.md: edge.report link missing ?ref=gemini-cli: {line.strip()[:80]}",
                )
    return urls


def validate_goose(root: Path) -> list[str]:
    goose_dir = root / "integrations" / "goose"
    if not goose_dir.is_dir():
        return []
    urls: list[str] = []
    recipes = sorted(goose_dir.glob("*.yaml"))
    check(len(recipes) >= 2, "integrations/goose/: expected at least 2 recipe YAML files")
    required = {"vouch-dependency-check.yaml", "vet-x402-payment.yaml"}
    names = {p.name for p in recipes}
    check(required <= names, f"integrations/goose/: missing recipes {required - names}")
    for recipe_path in recipes:
        data = yaml.safe_load(recipe_path.read_text())
        check(isinstance(data, dict), f"{recipe_path}: root must be a mapping")
        if not isinstance(data, dict):
            continue
        for key in ("title", "description", "version"):
            check(bool(data.get(key)), f"{recipe_path}: missing {key}")
        instr = (data.get("instructions") or "") + (data.get("prompt") or "")
        check(
            "consent" in instr.lower() or "approval" in instr.lower(),
            f"{recipe_path}: instructions must require user consent before paid calls",
        )
        for ext in data.get("extensions") or []:
            if not isinstance(ext, dict):
                continue
            if ext.get("type") == "streamable_http":
                uri = ext.get("uri", "")
                check(
                    isinstance(uri, str) and REF_PATTERNS["goose"].search(uri),
                    f"{recipe_path} extension {ext.get('name')}: uri must include ?ref=goose",
                )
                if isinstance(uri, str) and uri.startswith("https://"):
                    urls.append(uri)
            if ext.get("cmd") == "npx" and "check-before-pay" in str(ext.get("args", [])):
                check(
                    "env_keys" in ext,
                    f"{recipe_path}: check-before-pay must declare env_keys (optional payer)",
                )
    check((goose_dir / "README.md").is_file(), "integrations/goose/README.md missing")
    return urls


def validate_opencode(root: Path) -> list[str]:
    cfg_path = root / "integrations" / "opencode" / "opencode.json"
    if not cfg_path.is_file():
        return []
    urls: list[str] = []
    data = load_json(cfg_path)
    if data is None:
        return urls
    check(data.get("$schema") == "https://opencode.ai/config.json", "opencode.json: $schema")
    servers = (data.get("mcp") or {}).get("servers") or {}
    check(len(servers) >= 3, "opencode.json: expected at least 3 MCP servers")
    for name, srv in servers.items():
        if not isinstance(srv, dict):
            continue
        if srv.get("type") == "remote":
            url = srv.get("url", "")
            check(
                isinstance(url, str) and REF_PATTERNS["opencode"].search(url),
                f"opencode mcp {name}: url must include ?ref=opencode",
            )
            if isinstance(url, str) and url.startswith("https://"):
                urls.append(url)
        if "check-before-pay" in name and srv.get("type") == "local":
            check(srv.get("disabled") is True, "opencode check-before-pay should be disabled by default")
    base = root / "integrations" / "opencode"
    commands_dir = base / ".opencode" / "commands"
    agents_dir = base / ".opencode" / "agents"
    check(commands_dir.is_dir(), "integrations/opencode/.opencode/commands/ missing")
    check(agents_dir.is_dir(), "integrations/opencode/.opencode/agents/ missing")
    if commands_dir.is_dir():
        check(len(list(commands_dir.glob("*.md"))) >= 2, "opencode: expected at least 2 commands")
    if agents_dir.is_dir():
        check(len(list(agents_dir.glob("*.md"))) >= 2, "opencode: expected at least 2 agents")
    check((base / "README.md").is_file(), "integrations/opencode/README.md missing")
    verify_opencode_client_config(base)
    return urls


def verify_opencode_client_config(opencode_dir: Path) -> None:
    """Confirm OpenCode CLI merges mcp.servers from opencode.json (v2 layout)."""
    tmp = Path(tempfile.mkdtemp(prefix="x402-opencode-"))
    try:
        shutil.copy2(opencode_dir / "opencode.json", tmp / "opencode.json")
        shutil.copytree(opencode_dir / ".opencode", tmp / ".opencode")
        proc = subprocess.run(
            ["npx", "-y", "@opencode/cli@2.7.0", "debug", "config"],
            cwd=tmp,
            capture_output=True,
            text=True,
            timeout=180,
            check=False,
        )
        if proc.returncode != 0:
            failures.append(
                f"opencode debug config failed: {proc.stderr.strip() or proc.stdout.strip()}"
            )
            return
        docs = json.loads(proc.stdout)
        merged: dict = {}
        for doc in docs:
            if doc.get("type") != "document":
                continue
            info = doc.get("info") or {}
            servers = (info.get("mcp") or {}).get("servers") or {}
            merged.update(servers)
        for name in ("vouch", "pathmint", "edge-signals"):
            check(name in merged, f"opencode client config missing mcp.servers.{name}")
        print(f"  OpenCode debug config: {len(merged)} MCP server(s) merged")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"opencode debug config: {exc}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def mcp_tools_list(url: str) -> list[str]:
    init_body = json.dumps(
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "validate-integrations", "version": "1.0"},
            },
        }
    ).encode()
    list_body = json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}).encode()
    headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
    for payload in (init_body, list_body):
        req = urllib.request.Request(url, data=payload, headers=headers, method="POST")
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read().decode()
    data = json.loads(raw)
    tools = data.get("result", {}).get("tools", [])
    return [t["name"] for t in tools if isinstance(t, dict) and "name" in t]


def validate_mcp_urls(urls: list[str]) -> None:
    seen = sorted(set(urls))
    for url in seen:
        if not MCP_URL_RE.match(url.split("#", 1)[0]):
            failures.append(f"MCP url not allowlisted: {url}")
            continue
        try:
            names = mcp_tools_list(url)
        except Exception as exc:  # noqa: BLE001
            failures.append(f"MCP tools/list failed for {url}: {exc}")
            continue
        check(len(names) >= 1, f"MCP {url}: tools/list returned no tools")
        print(f"  MCP OK {url} ({len(names)} tools)")


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent)
    print(f"Validating integrations under {root}\n")
    urls: list[str] = []
    urls.extend(validate_gemini(root))
    urls.extend(validate_goose(root))
    urls.extend(validate_opencode(root))
    has_any = (root / "gemini-extension.json").is_file() or (root / "integrations" / "goose").is_dir()
    has_any = has_any or (root / "integrations" / "opencode" / "opencode.json").is_file()
    if not has_any:
        check(False, "no integration artifacts found")
    if urls:
        print("\n--- live MCP tools/list (unpaid) ---")
        validate_mcp_urls(urls)
    print()
    if failures:
        print(f"FAILED — {len(failures)} problem(s) across {checks} checks:")
        for f in failures:
            print(f"  ✗ {f}")
        return 1
    print(f"PASS — {checks} integration checks")
    return 0


if __name__ == "__main__":
    sys.exit(main())