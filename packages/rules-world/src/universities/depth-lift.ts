/*
 * Multiverse Mages — the institutional depth lift: the tier a mage reaches
 * because a college stands behind her rather than because of her lifespan.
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
 * ## What was wrong, measured rather than argued
 *
 * `species.depthCeiling` was a hard wall. `gatherFrontier`, `teachableTo` and
 * `#admitsLesson` all refuse a node above it, and `species-traits` says so in
 * the strongest available words — *"not a feasible research or teaching target
 * for that mage, **at any rate**"*.
 *
 * On `content/deep-magic` that wall is the whole of a species' relationship to
 * the late game. Reachable nodes inside the twelve v1 cells, computed over the
 * prerequisite closure:
 *
 * ```
 * depthCeiling  3    4    5    6    7
 * main         38   49   51   51   51
 * deep-magic   38   50   57   62   63
 * ```
 *
 * So deep magic is a **racial permission**. Orc (3) and human/gnome (4) are
 * locked out of thirteen nodes no amount of civilization can buy, while
 * draconic (7) needs no civilization at all. That is backwards: the author's
 * constraint is that *"humans can of course play long-termism"* **and** that
 * *"elves and dragons and dwarves need to get something for long-termism."*
 * Both have to be true at once, and a single scalar cannot make them both true.
 *
 * ## The rule, and why it is depth at the tier you are standing on
 *
 * `ages-of-magic.md` §2 already names the mechanism: a fully developed college
 * is how the short-lived reach the deepest magic, because throughput through
 * the *known* is what lets a novice arrive at the frontier with working years
 * left. So:
 *
 * > **`depthCeiling` is the tier a mage reaches unaided. A library lifts it by
 * > one tier for each rung of the ladder its shelves satisfy.**
 *
 * A rung is satisfied when the shelf holds {@link DEPTH_LIFT_NODES_REQUIRED}
 * **distinct nodes at the tier the mage currently tops out at** — not
 * cumulative, and not at the tier she is trying to reach. Two consequences, and
 * they are the design rather than a side effect:
 *
 * 1. **It cannot be bootstrapped by cheating.** To lift a human from 4 to 5 the
 *    college must hold six distinct tier-4 books, which humans can write. To
 *    lift her again from 5 to 6 it must hold six distinct **tier-5** books,
 *    which only a mage already lifted to 5 can produce. The ladder is walked one
 *    generation at a time or not at all, which is the civilizational chain
 *    §2 describes and the reason a teacher-only rule would not have worked — a
 *    human-only universe contains no teacher who holds an over-ceiling node, so
 *    a teaching lift can never inject the first one.
 * 2. **It is fragile in exactly the way long life is not.** Library depth is
 *    recomputed from live instances every tick. Upkeep degradation, decay, a
 *    Perdo raid or a burned library drop the count back under the rung, the lift
 *    evaporates, and every member's frontier shortens the same month. A dragon
 *    with `depthCeiling` 7 loses nothing when a library burns. **Long life buys
 *    solitude; institutions buy the same summit and can be taken away.**
 *
 * ## What it deliberately does *not* do
 *
 * It does not lift a mage with no affiliation, and it does not lift anyone in a
 * university whose `buildProgress` has not completed — `libraryCapital` already
 * answers `undefined` for both, and `undefined` here means "no lift" rather than
 * "zero shelf", which is the same distinction `libraryRateMultiplier` draws.
 *
 * It does not touch `teachCost`, `researchCost` or any rate. A lifted mage pays
 * the authored price for a tier-6 node; she is merely *allowed to try*. The
 * price is what keeps the lift from being a shortcut, and it is why the lift can
 * be generous without being free.
 *
 * ## Every magnitude here is untuned
 *
 * Stated the way `capital.ts` states it, and living in the same place for the
 * same reason: this is a balance table over an engine quantity, not authored
 * content in the sense `CLAUDE.md` enumerates (cells, nodes, species,
 * primitives, traditions). Whether it should instead become a content file is
 * an author decision, recorded in `docs/design/depth-as-institution.md`.
 */

import type { LibraryDepth } from './library.js';
import { TIER_COUNT } from './library.js';

/** Mirrors `@mm/content`'s `TuningStatus` without importing a type for a constant. */
export const DEPTH_LIFT_TUNING_STATUS = 'untuned';

/**
 * Distinct nodes a shelf must hold **at the mage's current top tier** to carry
 * her one tier past it.
 *
 * Six. The v1 subset on `content/deep-magic` holds 12 tier-4 nodes and 7 tier-5
 * nodes, so the first rung is half of what a college could possibly shelve and
 * the second is most of it. A number that a universe reaches by accident is not
 * an institution; a number it can never reach is the wall this replaces.
 */
export const DEPTH_LIFT_NODES_REQUIRED = 6;

/**
 * The most tiers an institution can add.
 *
 * Two, so that the shortest-lived species in the shipped table — orc, ceiling 3
 * — can reach 5 and no further, and human and gnome at 4 can reach the tier-6
 * summits. Nobody reaches tier 7 by institution alone; that rung stays draconic
 * and elven, which is what *"elves and dragons need to get something"* costs.
 * **This bound is the single most author-owned number in the module.**
 */
export const DEPTH_LIFT_MAX = 2;

/**
 * The tier this mage may research, teach into, or be taught, given the shelves
 * behind her.
 *
 * Pure, integer, and a function of nothing but its two arguments — no draw, no
 * clock, no state read. `undefined` depth is a mage who works alone.
 *
 * @param base - The species' authored `depthCeiling`.
 * @param depth - The library of the university she is affiliated with.
 */
export function effectiveDepthCeiling(base: number, depth: LibraryDepth | undefined): number {
  if (!Number.isInteger(base) || base < 0) {
    throw new RangeError(`a depthCeiling must be a non-negative integer, received ${String(base)}`);
  }
  if (depth === undefined || base === 0) return base;

  let ceiling = base;
  for (let step = 0; step < DEPTH_LIFT_MAX; step += 1) {
    if (ceiling >= TIER_COUNT) break;
    const heldAtCeiling = depth.distinctByTier[ceiling - 1] ?? 0;
    if (heldAtCeiling < DEPTH_LIFT_NODES_REQUIRED) break;
    ceiling += 1;
  }
  return ceiling;
}

/** How many tiers the institution added. `0` for a mage who works alone. */
export function institutionalDepthLift(base: number, depth: LibraryDepth | undefined): number {
  return effectiveDepthCeiling(base, depth) - base;
}
