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

import { describe, expect, it } from 'vitest';

import {
  DIRECTIONS,
  groupSprites,
  orderedSprites,
  parseSpritePath,
  reviewCoverage,
  type SpriteRef,
} from '@mm/content';

function refs(...paths: readonly string[]): SpriteRef[] {
  return paths.map((path) => {
    const ref = parseSpritePath(path);
    if (!ref) throw new Error(`not a sprite path: ${path}`);
    return ref;
  });
}

describe('parseSpritePath', () => {
  it('reads class, candidate and direction out of a path', () => {
    expect(parseSpritePath('style-bible/A1/south.png')).toEqual({
      assetClass: 'style-bible',
      candidate: 'A1',
      direction: 'south',
      href: 'style-bible/A1/south.png',
    });
  });

  it('ignores leading segments a folder picker prepends', () => {
    const ref = parseSpritePath('candidates/style-bible/B2/north-west.png');
    expect(ref?.assetClass).toBe('style-bible');
    expect(ref?.candidate).toBe('B2');
    expect(ref?.direction).toBe('north-west');
  });

  it('carries a separate href, since a browser resolves blobs not paths', () => {
    const ref = parseSpritePath('style-bible/A1/east.png', 'blob:abc123');
    expect(ref?.href).toBe('blob:abc123');
  });

  // The review tree holds manifests, an index, the generated contact sheet and
  // whatever the filesystem leaves lying around. A directory picker hands over
  // every one of them, so rejecting non-sprites is the module's real job.
  it.each([
    ['style-bible/A1.manifest.json', 'a manifest'],
    ['style-bible/index.json', 'an index'],
    ['style-bible/contact-sheet.png', 'the generated sheet, too shallow to parse'],
    ['style-bible/A1/.DS_Store', 'filesystem noise'],
    ['style-bible/A1/preview.png', 'a png that is not a direction'],
    ['A1/south.png', 'a path with no class segment'],
  ])('rejects %s (%s)', (path) => {
    expect(parseSpritePath(path)).toBeNull();
  });
});

describe('groupSprites', () => {
  it('groups candidates under their class, sorted', () => {
    const grouped = groupSprites(
      refs(
        'style-bible/B1/south.png',
        'style-bible/A1/south.png',
        'glyphs/T1/south.png',
      ),
    );
    expect(grouped.map((c) => c.id)).toEqual(['glyphs', 'style-bible']);
    expect(grouped[1]?.candidates.map((c) => c.id)).toEqual(['A1', 'B1']);
  });

  // PixelLab documents rate-limited calls landing only some directions. A
  // reviewer who approves such a candidate without being told has approved an
  // asset the client cannot draw from every angle.
  it('reports the rotations a partial candidate is missing', () => {
    const [assetClass] = groupSprites(
      refs('style-bible/A1/south.png', 'style-bible/A1/east.png'),
    );
    const candidate = assetClass?.candidates[0];
    expect(candidate?.missing).toEqual([
      'south-east',
      'north-east',
      'north',
      'north-west',
      'west',
      'south-west',
    ]);
  });

  it('reports no gaps when all eight land', () => {
    const [assetClass] = groupSprites(
      refs(...DIRECTIONS.map((d) => `style-bible/A1/${d}.png`)),
    );
    expect(assetClass?.candidates[0]?.missing).toEqual([]);
  });

  it('is idempotent, so re-picking a folder does not duplicate', () => {
    const once = groupSprites(refs('style-bible/A1/south.png'));
    const twice = groupSprites(
      refs('style-bible/A1/south.png', 'style-bible/A1/south.png'),
    );
    expect(twice).toEqual(once);
  });
});

describe('orderedSprites', () => {
  // A row that silently closed up would put one candidate's east view under
  // its neighbour's north, which is the comparison the grid exists to make.
  it('keeps a gap as a hole so every row has the same eight columns', () => {
    const [assetClass] = groupSprites(
      refs('style-bible/A1/south.png', 'style-bible/A1/east.png'),
    );
    const candidate = assetClass?.candidates[0];
    expect(candidate).toBeDefined();
    const ordered = orderedSprites(candidate!);
    expect(ordered).toHaveLength(DIRECTIONS.length);
    expect(ordered[0]).toBe('style-bible/A1/south.png');
    expect(ordered[1]).toBeNull();
    expect(ordered[2]).toBe('style-bible/A1/east.png');
  });

  it('orders south first, then clockwise', () => {
    const [assetClass] = groupSprites(
      refs(...DIRECTIONS.map((d) => `style-bible/A1/${d}.png`)),
    );
    expect(orderedSprites(assetClass!.candidates[0]!)).toEqual(
      DIRECTIONS.map((d) => `style-bible/A1/${d}.png`),
    );
  });
});

describe('reviewCoverage', () => {
  // One decision per class, not per candidate: eight candidates of one class
  // is one thing the reviewer has to settle.
  it('counts a class with eight candidates as one decision', () => {
    const classes = groupSprites(
      refs(...['A1', 'A2', 'B1'].map((c) => `style-bible/${c}/south.png`)),
    );
    expect(reviewCoverage(classes, {})).toEqual({
      total: 1,
      chosen: 0,
      undecided: ['style-bible'],
    });
  });

  it('counts a class as decided once one candidate is chosen', () => {
    const classes = groupSprites(
      refs('style-bible/A1/south.png', 'glyphs/T1/south.png'),
    );
    expect(reviewCoverage(classes, { 'style-bible': 'A1' })).toEqual({
      total: 2,
      chosen: 1,
      undecided: ['glyphs'],
    });
  });
});
