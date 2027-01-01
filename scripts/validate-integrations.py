#!/usr/bin/env python3
"""Validate Gemini CLI, goose, and OpenCode integration artifacts in this repo."""

from __future__ import annotations

import json
import os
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
        for key in ("title", "description", "version", "prompt"):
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
    validate_goose_doc_commands(root)
    return urls


BAD_GOOSE_PARAMS_RE = re.compile(r"--params(?:=\S+)?[^\\]*,\S*=", re.MULTILINE)


def extract_bash_goose_commands(*paths: Path) -> list[str]:
    lines_out: list[str] = []
    for path in paths:
        if not path.is_file():
            continue
        in_bash = False
        pending = ""
        for raw in path.read_text().splitlines():
            line = raw.strip()
            if line.startswith("```bash"):
                in_bash = True
                pending = ""
                continue
            if in_bash and line.startswith("```"):
                in_bash = False
                pending = ""
                continue
            if not in_bash:
                continue
            if line.endswith("\\"):
                pending += line[:-1].rstrip() + " "
                continue
            if pending:
                line = (pending + line).strip()
                pending = ""
            if line.startswith("goose "):
                lines_out.append(line)
        if pending.strip().startswith("goose "):
            lines_out.append(pending.strip())
    return lines_out


def validate_goose_doc_commands(root: Path) -> None:
    """Parse-check goose examples: repeated --params only (goose 1.64.0)."""
    paths = [root / "integrations" / "goose" / "README.md", root / "README.md"]
    for md in root.rglob("*.md"):
        if "node_modules" in md.parts:
            continue
        text = md.read_text(errors="replace")
        if "--params" in text and BAD_GOOSE_PARAMS_RE.search(text):
            failures.append(f"{md}: comma-joined --params (use repeated flags for goose 1.64.0)")
    commands = extract_bash_goose_commands(*paths)
    check(len(commands) >= 4, "goose README: expected at least 4 documented goose commands")
    for cmd in commands:
        check(
            not BAD_GOOSE_PARAMS_RE.search(cmd),
            f"goose doc command must use repeated --params, not comma-joined: {cmd[:120]}",
        )
        if "seller_url=" in cmd and "?" in cmd:
            check(
                "'seller_url=" in cmd or '"seller_url=' in cmd,
                f"goose doc: quote seller_url values containing ?: {cmd[:120]}",
            )
    goose_bin = shutil.which("goose")
    if goose_bin is None:
        candidate = Path("/tmp/goose-1.64.0/goose")
        if candidate.is_file():
            goose_bin = str(candidate)
    if not goose_bin:
        print("  goose doc commands: parse-check only (goose binary not installed)")
        return
    exec_commands = [c for c in commands if "goose run" not in c]
    skipped_run = len(commands) - len(exec_commands)
    for cmd in exec_commands:
        if goose_bin:
            cmd = cmd.replace("goose ", f"{goose_bin} ", 1)
        proc = subprocess.run(
            cmd,
            shell=True,
            cwd=root,
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
        combined = (proc.stdout + proc.stderr).lower()
        if "provide values for the following required parameters" in combined:
            failures.append(f"goose doc command rejected params: {cmd}")
            continue
        if proc.returncode != 0:
            failures.append(f"goose doc command failed: {cmd} -> {(proc.stderr or proc.stdout)[:200]}")
    if goose_bin:
        print(
            f"  goose doc commands: executed {len(exec_commands)} with {goose_bin}"
            f" ({skipped_run} goose run deferred to scripts/test-integration-docs.sh)"
        )


def opencode_mcp_servers(mcp: dict) -> dict[str, dict]:
    if not isinstance(mcp, dict):
        return {}
    if isinstance(mcp.get("servers"), dict):
        return {k: v for k, v in mcp["servers"].items() if isinstance(v, dict)}
    return {
        k: v
        for k, v in mcp.items()
        if k != "servers" and isinstance(v, dict) and v.get("type") in ("remote", "local")
    }


def collect_opencode_urls(servers: dict[str, dict]) -> list[str]:
    urls: list[str] = []
    for name, srv in servers.items():
        if srv.get("type") == "remote":
            url = srv.get("url", "")
            check(
                isinstance(url, str) and REF_PATTERNS["opencode"].search(url),
                f"opencode mcp {name}: url must include ?ref=opencode",
            )
            if isinstance(url, str) and url.startswith("https://"):
                urls.append(url)
    return urls


def validate_opencode_file(path: Path, *, expect_flat: bool) -> list[str]:
    urls: list[str] = []
    data = load_json(path)
    if data is None:
        return urls
    check(data.get("$schema") == "https://opencode.ai/config.json", f"{path.name}: $schema")
    mcp = data.get("mcp") or {}
    if expect_flat:
        check(
            "servers" not in mcp or not mcp.get("servers"),
            f"{path.name}: default config must use flat mcp (opencode-ai@1.19.6), not mcp.servers only",
        )
        for name in ("vouch", "pathmint", "edge-signals"):
            check(name in mcp, f"{path.name}: flat mcp.{name} required")
        cbp = mcp.get("check-before-pay") or {}
        if cbp.get("type") == "local":
            check(cbp.get("enabled") is False, f"{path.name}: check-before-pay should have enabled:false")
    else:
        servers_block = mcp.get("servers")
        check(isinstance(servers_block, dict), f"{path.name}: mcp.servers object required")
        for name in ("vouch", "pathmint", "edge-signals"):
            check(name in servers_block, f"{path.name}: mcp.servers.{name} required")
        cbp = (servers_block or {}).get("check-before-pay") or {}
        if cbp.get("type") == "local":
            check(cbp.get("disabled") is True, f"{path.name}: check-before-pay should have disabled:true")
    servers = opencode_mcp_servers(mcp)
    check(len(servers) >= 3, f"{path.name}: expected at least 3 MCP servers")
    urls.extend(collect_opencode_urls(servers))
    return urls


def validate_opencode(root: Path) -> list[str]:
    cfg_path = root / "integrations" / "opencode" / "opencode.json"
    if not cfg_path.is_file():
        return []
    urls: list[str] = []
    urls.extend(validate_opencode_file(cfg_path, expect_flat=True))
    v2_path = root / "integrations" / "opencode" / "v2" / "opencode.json"
    check(v2_path.is_file(), "integrations/opencode/v2/opencode.json missing (for @opencode/cli@2.7.0)")
    if v2_path.is_file():
        urls.extend(validate_opencode_file(v2_path, expect_flat=False))
    base = root / "integrations" / "opencode"
    commands_dir = base / ".opencode" / "commands"
    agents_dir = base / ".opencode" / "agents"
    check(commands_dir.is_dir(), "integrations/opencode/.opencode/commands/ missing")
    check(agents_dir.is_dir(), "integrations/opencode/.opencode/agents/ missing")
    if commands_dir.is_dir():
        check(len(list(commands_dir.glob("*.md"))) >= 2, "opencode: expected at least 2 commands")
    if agents_dir.is_dir():
        check(len(list(agents_dir.glob("*.md"))) >= 2, "opencode: expected at least 2 agents")
    readme = base / "README.md"
    check(readme.is_file(), "integrations/opencode/README.md missing")
    if readme.is_file():
        body = readme.read_text()
        check("opencode-ai@1.19.6" in body, "opencode README must pin opencode-ai@1.19.6")
        check("@opencode/cli@2.7.0" in body, "opencode README must pin @opencode/cli@2.7.0")
        check(
            "project directory" in body.lower() or "project root" in body.lower(),
            "opencode README must say to run from the user's project (not this repo)",
        )
        check("few seconds" in body.lower() or "retry" in body.lower(), "opencode README must note mcp list warmup/retry")
        check("v2/opencode.json" in body, "opencode README must reference v2/opencode.json")
        check("project root" in body.lower() or "your project" in body.lower(), "opencode README must say copy to project root")
    verify_opencode_client_config(base)
    return urls


def merged_agent_command_keys(info: dict) -> tuple[set[str], set[str]]:
    agents = info.get("agents") or info.get("agent") or {}
    commands = info.get("commands") or info.get("command") or {}
    if not isinstance(agents, dict):
        agents = {}
    if not isinstance(commands, dict):
        commands = {}
    return set(agents.keys()), set(commands.keys())


def parse_opencode_debug_documents(stdout: str) -> list[dict]:
    raw = stdout.strip()
    if raw.startswith("["):
        docs = json.loads(raw)
        return [d.get("info") or {} for d in docs if isinstance(d, dict) and d.get("type") == "document"]
    if raw.startswith("{"):
        return [json.loads(raw)]
    return []


def verify_opencode_client_config(opencode_dir: Path) -> None:
    """Load shipped configs with opencode-ai@1.19.6 and @opencode/cli@2.7.0."""
    scenarios = (
        (
            "opencode-ai@1.19.6",
            opencode_dir / "opencode.json",
            "opencode-ai@1.19.6",
            ["mcp", "list"],
        ),
        (
            "opencode-ai@1.19.6 debug",
            opencode_dir / "opencode.json",
            "opencode-ai@1.19.6",
            ["debug", "config"],
        ),
        (
            "@opencode/cli@2.7.0 (flat opencode.json)",
            opencode_dir / "opencode.json",
            "@opencode/cli@2.7.0",
            ["--standalone", "debug", "config"],
        ),
        (
            "@opencode/cli@2.7.0 (v2/opencode.json)",
            opencode_dir / "v2" / "opencode.json",
            "@opencode/cli@2.7.0",
            ["--standalone", "debug", "config"],
        ),
    )
    for label, src, npx_pkg, extra_args in scenarios:
        tmp = Path(tempfile.mkdtemp(prefix="x402-opencode-"))
        home = Path(tempfile.mkdtemp(prefix="x402-opencode-home-"))
        try:
            if not src.is_file():
                failures.append(f"{label}: missing config {src}")
                continue
            shutil.copy2(src, tmp / "opencode.json")
            if (opencode_dir / ".opencode").is_dir():
                shutil.copytree(opencode_dir / ".opencode", tmp / ".opencode")
            env = {**os.environ, "HOME": str(home)}
            proc = subprocess.run(
                ["npx", "-y", npx_pkg, *extra_args],
                cwd=tmp,
                capture_output=True,
                text=True,
                timeout=180,
                check=False,
                env=env,
            )
            out = proc.stdout + proc.stderr
            if proc.returncode != 0:
                failures.append(f"{label}: CLI failed: {out.strip()[:300]}")
                continue
            if extra_args == ["mcp", "list"]:
                for name in ("vouch", "pathmint", "edge-signals"):
                    check(name in out, f"{label}: mcp list missing {name}")
                check("connected" in out.lower(), f"{label}: mcp list should show connected servers")
                print(f"  {label}: mcp list OK")
                continue
            infos = parse_opencode_debug_documents(proc.stdout)
            check(bool(infos), f"{label}: debug config produced no documents")
            merged_servers: dict = {}
            all_agents: set[str] = set()
            all_commands: set[str] = set()
            for info in infos:
                merged_servers.update(opencode_mcp_servers(info.get("mcp") or {}))
                agents, commands = merged_agent_command_keys(info)
                all_agents |= agents
                all_commands |= commands
            for name in ("vouch", "pathmint", "edge-signals"):
                check(name in merged_servers, f"{label}: merged config missing MCP {name}")
            for name in ("vouch-screener", "x402-vetter"):
                check(name in all_agents, f"{label}: missing agent {name}")
            for name in ("vouch-package", "vet-x402"):
                check(name in all_commands, f"{label}: missing command {name}")
            print(f"  {label}: debug config OK ({len(merged_servers)} MCP servers)")
        except Exception as exc:  # noqa: BLE001
            failures.append(f"{label}: {exc}")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
            shutil.rmtree(home, ignore_errors=True)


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