/*
 * Multiverse Mages — grouping generated sprite candidates for art review.
 * Copyright (C) 2026 Ann Kelner
 *
 * This program is free software: you can redistribute it and/or modify it under
 * the terms of the GNU Affero General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option) any
 * later version. See the LICENSE file at the repository root, or
 * <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Pure leaf module for the art review harness (art-plan §4). Like
 * `audio-selection-merge.ts` it must import nothing: `tools/review/index.html`
 * loads the built output of this file directly in a browser, so even a single
 * `node:` import would break the page. Build with `npm run typecheck` before
 * opening the page — `dist/` is gitignored, and the page imports the built
 * `.js`, not this source file.
 *
 * The choice this module encodes is that art review is **grid-shaped**, where
 * audio review is sequential. Takes are auditioned one at a time because two
 * cannot be heard at once; sprites must be seen side by side, because
 * art-plan §4 is explicit that "style drift is invisible asset-by-asset and
 * obvious in a grid." The first style-bible pilot demonstrated it: eight
 * individually competent candidates, and the fact that none of them was a
 * dwarf was only visible with all eight in one view.
 */

/**
 * The eight rotations PixelLab emits, in compass order starting at south.
 *
 * South leads because it is the face the generator treats as canonical — it is
 * the reference view a v3 rotation is built from — and because a reviewer
 * comparing candidates looks at faces first.
 */
export const DIRECTIONS = [
  'south',
  'south-east',
  'east',
  'north-east',
  'north',
  'north-west',
  'west',
  'south-west',
] as const;

/** One of the eight rotations a completed character carries. */
export type Direction = (typeof DIRECTIONS)[number];

/** A sprite file located within a candidate directory. */
export interface SpriteRef {
  readonly assetClass: string;
  readonly candidate: string;
  readonly direction: Direction;
  /** Opaque handle the page resolves to something an `<img>` can load. */
  readonly href: string;
}

/** One generated candidate, with whichever rotations actually landed. */
export interface Candidate {
  readonly id: string;
  readonly sprites: Readonly<Partial<Record<Direction, string>>>;
  /** Rotations this candidate is missing, in `DIRECTIONS` order. */
  readonly missing: readonly Direction[];
}

/** A class of assets reviewed together — the unit the contact sheet shows. */
export interface AssetClass {
  readonly id: string;
  readonly candidates: readonly Candidate[];
}

const DIRECTION_SET: ReadonlySet<string> = new Set(DIRECTIONS);

function isDirection(value: string): value is Direction {
  return DIRECTION_SET.has(value);
}

/**
 * Parses `<class>/<candidate>/<direction>.png` out of a relative path.
 *
 * Returns `null` for anything that is not a sprite — manifests, index files,
 * the generated contact sheet, and `.DS_Store` all live in the same tree, and
 * a directory picker hands over every one of them.
 *
 * Extra leading segments are tolerated and ignored, because a browser folder
 * picker prefixes whatever directory the reviewer happened to select.
 */
export function parseSpritePath(path: string, href = path): SpriteRef | null {
  const parts = path.split('/').filter((part) => part.length > 0);
  if (parts.length < 3) return null;

  const file = parts[parts.length - 1] ?? '';
  const match = /^(?<name>.+)\.png$/u.exec(file);
  if (!match?.groups) return null;

  const direction = match.groups['name'] ?? '';
  if (!isDirection(direction)) return null;

  const candidate = parts[parts.length - 2] ?? '';
  const assetClass = parts[parts.length - 3] ?? '';
  if (candidate.length === 0 || assetClass.length === 0) return null;

  return { assetClass, candidate, direction, href };
}

/**
 * Groups sprite refs into classes of candidates, recording gaps rather than
 * hiding them.
 *
 * A partially-landed candidate is a real case, not a defensive hypothetical:
 * PixelLab's own tooling documents rate-limited calls landing five of eight
 * directions. A reviewer who approves such a candidate without being told has
 * approved an asset the client cannot draw from every angle, so `missing` is
 * carried through to the page rather than filtered out here.
 */
export function groupSprites(refs: readonly SpriteRef[]): AssetClass[] {
  const classes = new Map<string, Map<string, Partial<Record<Direction, string>>>>();

  for (const ref of refs) {
    let candidates = classes.get(ref.assetClass);
    if (!candidates) {
      candidates = new Map();
      classes.set(ref.assetClass, candidates);
    }
    let sprites = candidates.get(ref.candidate);
    if (!sprites) {
      sprites = {};
      candidates.set(ref.candidate, sprites);
    }
    // First ref for a direction wins, so a re-picked folder is idempotent.
    sprites[ref.direction] ??= ref.href;
  }

  return [...classes.entries()]
    .map(([id, candidates]) => ({
      id,
      candidates: [...candidates.entries()]
        .map(([candidateId, sprites]) => ({
          id: candidateId,
          sprites,
          missing: DIRECTIONS.filter((direction) => !(direction in sprites)),
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Orders a candidate's sprites for display, `DIRECTIONS` first and gaps kept.
 *
 * Gaps are returned as `null` rather than dropped so that every row in the
 * contact sheet has the same eight columns. A row that silently closed up
 * would put a candidate's east view under its neighbour's north, which is
 * precisely the comparison the grid exists to make.
 */
export function orderedSprites(candidate: Candidate): readonly (string | null)[] {
  return DIRECTIONS.map((direction) => candidate.sprites[direction] ?? null);
}

/** How much of a class has been decided. */
export interface ReviewCoverage {
  readonly total: number;
  readonly chosen: number;
  readonly undecided: readonly string[];
}

/**
 * Reports review progress across classes.
 *
 * Counted per class, not per candidate: the reviewer's job is to pick one
 * winner from each class, so eight candidates in one class is one decision.
 */
export function reviewCoverage(
  classes: readonly AssetClass[],
  selections: Readonly<Record<string, string>>,
): ReviewCoverage {
  const undecided = classes
    .filter((assetClass) => !(assetClass.id in selections))
    .map((assetClass) => assetClass.id);
  return { total: classes.length, chosen: classes.length - undecided.length, undecided };
}
