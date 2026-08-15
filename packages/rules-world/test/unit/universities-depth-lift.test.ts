/*
 * Multiverse Mages — the institutional depth lift: the same summit, two roads.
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
 * The rule under test is one sentence — *a library lifts a mage's depth ceiling
 * by one tier for each rung its shelves satisfy* — and every case below is a
 * property of that sentence that the design depends on, rather than an example
 * of it working.
 *
 * The two that matter most are the **bootstrap** case and the **fragility**
 * case. If the first fails, an institution is a cheat code; if the second fails,
 * an institution is a permanent upgrade and long life buys nothing.
 */

import { describe, expect, it } from 'vitest';

import {
  DEPTH_LIFT_MAX,
  DEPTH_LIFT_NODES_REQUIRED,
  TIER_COUNT,
  effectiveDepthCeiling,
  institutionalDepthLift,
} from '../../src/index.js';
import type { LibraryDepth } from '../../src/index.js';

/** A shelf holding exactly the stated distinct nodes at each tier, 1-indexed. */
function shelfOf(perTier: Partial<Record<number, number>>): LibraryDepth {
  const distinctByTier = Array.from({ length: TIER_COUNT }, (_, i) => perTier[i + 1] ?? 0);
  const cumulativeByTier: number[] = [];
  let running = 0;
  for (const n of distinctByTier) {
    running += n;
    cumulativeByTier.push(running);
  }
  return {
    distinctByTier,
    cumulativeByTier,
    distinctNodes: running,
    instanceCount: running,
    grimoireCount: 0,
  };
}

const FULL = DEPTH_LIFT_NODES_REQUIRED;

describe('a mage who works alone reaches exactly what her species reaches', () => {
  it('lifts nobody without a library', () => {
    for (const base of [3, 4, 5, 6, 7]) {
      expect(effectiveDepthCeiling(base, undefined)).toBe(base);
      expect(institutionalDepthLift(base, undefined)).toBe(0);
    }
  });

  it('lifts nobody from an empty shelf', () => {
    expect(effectiveDepthCeiling(4, shelfOf({}))).toBe(4);
  });

  it('refuses a nonsense ceiling rather than defaulting one', () => {
    expect(() => effectiveDepthCeiling(-1, undefined)).toThrow(RangeError);
    expect(() => effectiveDepthCeiling(2.5, undefined)).toThrow(RangeError);
  });
});

describe('the rung is depth at the tier you are standing on', () => {
  it('lifts a human from 4 to 5 on a thorough tier-4 shelf', () => {
    expect(effectiveDepthCeiling(4, shelfOf({ 4: FULL }))).toBe(5);
  });

  it('does not lift on one book short', () => {
    expect(effectiveDepthCeiling(4, shelfOf({ 4: FULL - 1 }))).toBe(4);
  });

  it('reads the tier, not the total — a broad shallow library lifts nobody', () => {
    // Forty books, none of them at the frontier this mage stands on.
    expect(effectiveDepthCeiling(4, shelfOf({ 1: 10, 2: 10, 3: 20 }))).toBe(4);
  });

  it('is keyed on the mage, so one library answers two species differently', () => {
    const shelf = shelfOf({ 3: FULL, 4: FULL });
    expect(effectiveDepthCeiling(3, shelf)).toBe(5); // orc: 3 → 4 → 5
    expect(effectiveDepthCeiling(4, shelf)).toBe(5); // human: 4 → 5, then stalls
    expect(effectiveDepthCeiling(5, shelf)).toBe(5); // dwarf: nothing at tier 5 to stand on
  });
});

describe('the ladder cannot be bootstrapped, which is the whole design', () => {
  it('needs depth at tier 5 to carry a human past 5, which only a lifted human writes', () => {
    expect(effectiveDepthCeiling(4, shelfOf({ 4: FULL }))).toBe(5);
    expect(effectiveDepthCeiling(4, shelfOf({ 4: FULL, 5: FULL }))).toBe(6);
  });

  it('cannot skip a rung: tier-5 depth alone does nothing for a mage stuck at 4', () => {
    expect(effectiveDepthCeiling(4, shelfOf({ 5: 100, 6: 100, 7: 100 }))).toBe(4);
  });

  it('never adds more than the authored maximum', () => {
    const everything = shelfOf({ 1: 99, 2: 99, 3: 99, 4: 99, 5: 99, 6: 99, 7: 99 });
    for (const base of [1, 2, 3, 4, 5]) {
      expect(institutionalDepthLift(base, everything)).toBeLessThanOrEqual(DEPTH_LIFT_MAX);
    }
  });

  it('never exceeds the deepest tier content can express', () => {
    const everything = shelfOf({ 1: 99, 2: 99, 3: 99, 4: 99, 5: 99, 6: 99, 7: 99 });
    expect(effectiveDepthCeiling(7, everything)).toBe(TIER_COUNT);
    expect(effectiveDepthCeiling(6, everything)).toBe(TIER_COUNT);
  });
});

describe('an institution can be taken away and a lifespan cannot', () => {
  it('drops the lift the month the shelf falls under the rung', () => {
    const held = shelfOf({ 4: FULL, 5: FULL });
    expect(effectiveDepthCeiling(4, held)).toBe(6);

    // One tier-4 book burns. Both rungs go, not just the second: the mage is
    // standing on the tier-4 shelf, and it is no longer thorough.
    const burned = shelfOf({ 4: FULL - 1, 5: FULL });
    expect(effectiveDepthCeiling(4, burned)).toBe(4);
  });

  it('takes nothing from a species that never needed the institution', () => {
    expect(effectiveDepthCeiling(7, shelfOf({}))).toBe(7);
    expect(effectiveDepthCeiling(7, undefined)).toBe(7);
  });

  it('reaches the same summit by two roads', () => {
    const draconicAlone = effectiveDepthCeiling(7, undefined);
    const humanWithACollege = effectiveDepthCeiling(4, shelfOf({ 4: FULL, 5: FULL }));
    expect(draconicAlone).toBeGreaterThan(humanWithACollege);
    // …but the human is now inside the deep grid, which is the claim that
    // matters: tier 6 is where `content/deep-magic` puts the hive minds and the
    // non-euclidean building, and she was previously locked out at 4.
    expect(humanWithACollege).toBe(6);
  });
});
