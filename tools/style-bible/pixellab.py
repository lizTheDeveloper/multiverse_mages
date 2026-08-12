# Multiverse Mages — PixelLab MCP-over-HTTP client.
# Copyright (C) 2026 Ann Kelner
#
# This program is free software: you can redistribute it and/or modify it under
# the terms of the GNU Affero General Public License as published by the Free
# Software Foundation, either version 3 of the License, or (at your option) any
# later version. See the LICENSE file at the repository root, or
# <https://www.gnu.org/licenses/>.
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Thin PixelLab MCP-over-HTTP client for the style-bible pilot.

Uses the MCP JSON-RPC endpoint (docs/design/art-plan.md 4) rather than the bare
REST API, so recorded inputs stay valid for the MCP-based pipeline later.
"""
import json
import os
import pathlib
import sys
import urllib.request

ENDPOINT = "https://api.pixellab.ai/mcp"
REPO = pathlib.Path(__file__).resolve().parents[2]


def api_key() -> str:
    key = os.environ.get("PIXELLAB_API_KEY")
    if key:
        return key
    for line in (REPO / ".env").read_text().splitlines():
        if line.startswith("PIXELLAB_API_KEY="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("no PIXELLAB_API_KEY")


_id = [0]


def call(tool: str, args: dict) -> str:
    _id[0] += 1
    payload = json.dumps({
        "jsonrpc": "2.0",
        "id": _id[0],
        "method": "tools/call",
        "params": {"name": tool, "arguments": args},
    }).encode()
    req = urllib.request.Request(
        ENDPOINT,
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key()}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        },
    )
    with urllib.request.urlopen(req, timeout=300) as resp:
        body = resp.read().decode()
    chunks = [ln[6:] for ln in body.splitlines() if ln.startswith("data: ")]
    if not chunks:
        return body
    doc = json.loads(chunks[-1])
    if "error" in doc:
        return "MCP-ERROR " + json.dumps(doc["error"])
    out = []
    for part in doc.get("result", {}).get("content", []):
        if part.get("type") == "text":
            out.append(part["text"])
        else:
            out.append(f"<{part.get('type')}>")
    if doc.get("result", {}).get("isError"):
        return "TOOL-ERROR " + "\n".join(out)
    return "\n".join(out)


if __name__ == "__main__":
    print(call(sys.argv[1], json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}))
