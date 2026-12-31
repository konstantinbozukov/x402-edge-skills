#!/usr/bin/env python3
"""OpenAI-compatible HTTP stub for goose integration tests (no real LLM key)."""
from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

MOCK_MARKER = "Integration test mock complete."
ERROR_MODE = "--error" in sys.argv
args = [a for a in sys.argv[1:] if not a.startswith("-")]


def _assistant_message(req: dict) -> tuple[dict, str]:
    tools = req.get("tools") or []
    finish = "stop"
    message: dict[str, object] = {"role": "assistant", "content": MOCK_MARKER}
    for tool in tools:
        fn = tool.get("function") or {}
        if fn.get("name") == "final_output":
            message = {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "id": "call_mock_final_output",
                        "type": "function",
                        "function": {
                            "name": "final_output",
                            "arguments": json.dumps({"message": MOCK_MARKER}),
                        },
                    }
                ],
            }
            finish = "tool_calls"
            break
    return message, finish


def _stream_body(model: str, message: dict, finish: str) -> bytes:
    chunks: list[str] = []
    rid = "mock-goose-test"
    base = {
        "id": rid,
        "object": "chat.completion.chunk",
        "model": model,
        "choices": [{"index": 0, "delta": {}, "finish_reason": None}],
    }

    if message.get("tool_calls"):
        base["choices"][0]["delta"] = {
            "role": "assistant",
            "tool_calls": message["tool_calls"],
        }
        chunks.append(f"data: {json.dumps(base)}\n\n")
    else:
        content = str(message.get("content") or "")
        base["choices"][0]["delta"] = {"role": "assistant", "content": content}
        chunks.append(f"data: {json.dumps(base)}\n\n")

    end = {
        "id": rid,
        "object": "chat.completion.chunk",
        "model": model,
        "choices": [{"index": 0, "delta": {}, "finish_reason": finish}],
        "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
    }
    chunks.append(f"data: {json.dumps(end)}\n\n")
    chunks.append("data: [DONE]\n\n")
    return "".join(chunks).encode()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args: object) -> None:
        return

    def _json(self, status: int, payload: object) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path.rstrip("/").endswith("/models"):
            self._json(200, {"data": [{"id": "gpt-4o-mini"}]})
            return
        self.send_response(200)
        self.end_headers()

    def do_POST(self) -> None:
        if ERROR_MODE:
            self._json(500, {"error": {"message": "mock error mode", "type": "server_error"}})
            return
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length)
        if "chat/completions" not in self.path:
            self.send_response(404)
            self.end_headers()
            return
        try:
            req = json.loads(raw)
        except json.JSONDecodeError:
            self._json(400, {"error": {"message": "invalid json"}})
            return

        message, finish = _assistant_message(req)
        model = str(req.get("model") or "gpt-4o-mini")

        if req.get("stream"):
            body = _stream_body(model, message, finish)
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        self._json(
            200,
            {
                "id": "mock-goose-test",
                "object": "chat.completion",
                "choices": [{"index": 0, "message": message, "finish_reason": finish}],
                "usage": {
                    "prompt_tokens": 1,
                    "completion_tokens": 1,
                    "total_tokens": 2,
                },
            },
        )


def main() -> None:
    port = int(args[0]) if args else 18081
    HTTPServer(("127.0.0.1", port), Handler).serve_forever()


if __name__ == "__main__":
    main()