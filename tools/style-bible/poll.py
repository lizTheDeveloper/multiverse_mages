# Multiverse Mages — style bible pilot, poll step.
# Copyright (C) 2026 Ann Kelner
#
# This program is free software: you can redistribute it and/or modify it under
# the terms of the GNU Affero General Public License as published by the Free
# Software Foundation, either version 3 of the License, or (at your option) any
# later version. See the LICENSE file at the repository root, or
# <https://www.gnu.org/licenses/>.
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Poll the pilot candidates until every one is completed (or failed)."""
import json
import pathlib
import time

from pixellab import call

OUT = (pathlib.Path(__file__).resolve().parents[2]
       / "assets" / "candidates" / "style-bible")
RAW = OUT / "raw"
RAW.mkdir(parents=True, exist_ok=True)

index = json.loads((OUT / "index.json").read_text())
pending = {c["candidate"]: c["character_id"] for c in index}
done = {}

for attempt in range(80):
    for slug, cid in list(pending.items()):
        text = call("get_character", {"character_id": cid, "include_preview": False})
        first = text.splitlines()[0] if text else "(empty)"
        if "status: completed" in text or text.startswith(("MCP-ERROR", "TOOL-ERROR")):
            done[slug] = text
            (RAW / f"{slug}.txt").write_text(text)
            pending.pop(slug)
            print(f"[{attempt}] {slug} DONE -> {first}", flush=True)
        else:
            print(f"[{attempt}] {slug} {first}", flush=True)
    if not pending:
        break
    time.sleep(30)

print("\n=== remaining pending:", list(pending), flush=True)
print("=== sample completed payload ===", flush=True)
if done:
    print(next(iter(done.values())), flush=True)
