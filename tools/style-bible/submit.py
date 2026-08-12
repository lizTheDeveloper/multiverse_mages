# Multiverse Mages — style bible pilot, submit step.
# Copyright (C) 2026 Ann Kelner
#
# This program is free software: you can redistribute it and/or modify it under
# the terms of the GNU Affero General Public License as published by the Free
# Software Foundation, either version 3 of the License, or (at your option) any
# later version. See the LICENSE file at the repository root, or
# <https://www.gnu.org/licenses/>.
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Submit the style-bible pilot candidates and record a manifest per candidate."""
import json
import pathlib
import re

from pixellab import call

OUT = (pathlib.Path(__file__).resolve().parents[2]
       / "assets" / "candidates" / "style-bible")
DATE = "2026-08-12"

# One class generated wide (art-plan.md 5). Subject held fixed; only the style
# knobs vary, so the contact sheet isolates style rather than confounding it
# with subject drift.
DESCRIPTION = (
    "elderly dwarf archivist, long white beard, brass spectacles, "
    "deep maroon scholar robe, vellum grey tunic, holding a heavy "
    "leather-bound grimoire, muted ink and vellum palette, warm lamplight, "
    "low saturation"
)

BASE = {
    "description": DESCRIPTION,
    "body_type": "humanoid",
    "n_directions": 8,
    "size": 64,
    "view": "low top-down",
    "text_guidance_scale": 8.0,
}

CANDIDATES = [
    # A: standard mode, outline x shading grid. 1 generation each.
    ("A1", {"mode": "standard", "outline": "single color black outline", "shading": "flat shading", "detail": "medium detail"}),
    ("A2", {"mode": "standard", "outline": "single color black outline", "shading": "medium shading", "detail": "medium detail"}),
    ("A3", {"mode": "standard", "outline": "selective outline", "shading": "flat shading", "detail": "medium detail"}),
    ("A4", {"mode": "standard", "outline": "selective outline", "shading": "medium shading", "detail": "medium detail"}),
    ("A5", {"mode": "standard", "outline": "lineless", "shading": "flat shading", "detail": "medium detail"}),
    ("A6", {"mode": "standard", "outline": "lineless", "shading": "medium shading", "detail": "medium detail"}),
    # B: v3 mode probe. Ignores shading/proportions; outline+detail soft.
    ("B1", {"mode": "v3", "outline": "single color black outline", "detail": "medium detail"}),
    ("B2", {"mode": "v3", "outline": "selective outline", "detail": "high detail"}),
]

def label(slug: str, params: dict) -> str:
    bits = [params["mode"], params.get("outline", "-"), params.get("shading", "-")]
    return f"MM pilot {slug} " + " ".join(b.replace(" ", "-") for b in bits)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    for slug, params in CANDIDATES:
        args = dict(BASE)
        args.update(params)
        args["name"] = label(slug, params)

        raw = call("create_character", args)
        m = re.search(r"id:\s*([0-9a-f-]{36})", raw)
        if not m:
            print(f"{slug}: FAILED\n{raw}\n")
            continue
        cid = m.group(1)

        manifest = {
            "candidate": slug,
            "character_id": cid,
            "date": DATE,
            "tool": "pixellab create_character (MCP)",
            "endpoint": "https://api.pixellab.ai/mcp",
            "arguments": args,
            "submit_response": raw,
        }
        (OUT / f"{slug}.manifest.json").write_text(
            json.dumps(manifest, indent=2) + "\n"
        )
        index.append({"candidate": slug, "character_id": cid, **params})
        print(f"{slug}: {cid}")

    (OUT / "index.json").write_text(json.dumps(index, indent=2) + "\n")


if __name__ == "__main__":
    main()
