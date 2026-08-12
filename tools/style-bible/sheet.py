# Multiverse Mages — style bible pilot, contact sheet builder.
# Copyright (C) 2026 Ann Kelner
#
# This program is free software: you can redistribute it and/or modify it under
# the terms of the GNU Affero General Public License as published by the Free
# Software Foundation, either version 3 of the License, or (at your option) any
# later version. See the LICENSE file at the repository root, or
# <https://www.gnu.org/licenses/>.
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Download completed pilot sprites and build the review contact sheet.

art-plan.md 4: "style drift is invisible asset-by-asset and obvious in a grid."
The sheet is the artifact a human reviews; this script does not pick a winner.
"""
import json
import pathlib
import re
import urllib.request

from PIL import Image, ImageDraw

OUT = (pathlib.Path(__file__).resolve().parents[2]
       / "assets" / "candidates" / "style-bible")
RAW = OUT / "raw"

DIRS = ["south", "south-east", "east", "north-east",
        "north", "north-west", "west", "south-west"]

CELL = 96          # per-sprite cell in the sheet
PAD = 8
LABEL_H = 22
BG = (24, 20, 26)  # dark ground, matching the marketing art
FG = (226, 218, 205)


def fetch(url: str) -> bytes:
    # Backblaze 403s the default python-urllib User-Agent.
    req = urllib.request.Request(url, headers={"User-Agent": "curl/8.7.1"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def urls_from(text: str) -> dict:
    """Map direction -> url from a get_character payload."""
    found = {}
    in_rotations = False
    for line in text.splitlines():
        if line.startswith("rotations:"):
            in_rotations = True
            continue
        if line and not line.startswith(" "):
            in_rotations = False
        if not in_rotations:
            continue
        m = re.search(r"(https://\S+?\.png(?:\?\S+)?)", line)
        if not m:
            continue
        url = m.group(1)
        for d in sorted(DIRS, key=len, reverse=True):
            if re.search(rf"\b{re.escape(d)}\b", line) or f"/{d}." in url or f"_{d}" in url:
                found.setdefault(d, url)
                break
        else:
            found.setdefault("_unlabelled_%d" % len(found), url)
    return found


def main() -> None:
    index = json.loads((OUT / "index.json").read_text())
    rows = []

    for entry in index:
        slug = entry["candidate"]
        raw_path = RAW / f"{slug}.txt"
        if not raw_path.exists():
            print(f"{slug}: no raw payload, skipping")
            continue
        text = raw_path.read_text()
        urls = urls_from(text)
        if not urls:
            print(f"{slug}: no png urls found")
            continue

        cdir = OUT / slug
        cdir.mkdir(parents=True, exist_ok=True)
        saved = {}
        for d, url in urls.items():
            dest = cdir / f"{d}.png"
            if not dest.exists():
                dest.write_bytes(fetch(url))
            saved[d] = dest

        # Record the retrieved URLs into the manifest alongside the inputs.
        mpath = OUT / f"{slug}.manifest.json"
        manifest = json.loads(mpath.read_text())
        manifest["rotation_urls"] = urls
        manifest["files"] = {d: str(p.relative_to(OUT)) for d, p in saved.items()}
        mpath.write_text(json.dumps(manifest, indent=2) + "\n")

        rows.append((slug, entry, saved))
        print(f"{slug}: {len(saved)} sprites")

    if not rows:
        raise SystemExit("nothing to sheet")

    cols = max(len(s) for _, _, s in rows)
    width = PAD + cols * (CELL + PAD)
    height = PAD + len(rows) * (CELL + LABEL_H + PAD)
    sheet = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(sheet)

    for r, (slug, entry, saved) in enumerate(rows):
        y = PAD + r * (CELL + LABEL_H + PAD)
        caption = "{}  {}  {}  {}".format(
            slug, entry.get("mode", "?"),
            entry.get("outline", "-"), entry.get("shading", "-"))
        draw.text((PAD, y), caption, fill=FG)
        order = [d for d in DIRS if d in saved] + \
                [d for d in saved if d not in DIRS]
        for c, d in enumerate(order):
            img = Image.open(saved[d]).convert("RGBA")
            scale = max(1, min(CELL // max(img.width, img.height), 8))
            img = img.resize((img.width * scale, img.height * scale), Image.NEAREST)
            x = PAD + c * (CELL + PAD)
            box = (x + (CELL - img.width) // 2,
                   y + LABEL_H + (CELL - img.height) // 2)
            sheet.paste(img, box, img)

    dest = OUT / "contact-sheet.png"
    sheet.save(dest)
    print("sheet ->", dest, sheet.size)


if __name__ == "__main__":
    main()
