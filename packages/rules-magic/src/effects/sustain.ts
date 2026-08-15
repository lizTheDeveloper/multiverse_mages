/*
 * Multiverse Mages — the standing conditions that hold a node's effects open.
 * Copyright (C) 2026 Ann Kelner
 *
 * This program is free software: you can redistribute it and/or modify it under
 * the terms of the GNU Affero General Public License as published by the GNU
 * Free Software Foundation, either version 3 of the License, or (at your
 * option) any later version. See the LICENSE file at the repository root, or
 * <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * ## Modality, not a seventeenth primitive
 *
 * The sixteen primitives are verbs: what an effect *does*. Nothing in that set
 * can say *under what standing condition* it does it, and that is the axis
 * every deep working in `docs/design/deep-magic-set.md` turns out to need — a
 * fire that goes out if the roster lapses, a working uncastable by fewer than
 * twelve. Adding verbs would not have reached any of them, because none of them
 * is a new thing to do.
 *
 * So a sustain condition is authored beside the effects rather than as one, and
 * it is the first thing in the effect pipeline that can make a node's effects
 * *cost* something continuously instead of only paying out. The campaign's
 * standing rule is that an effect which adds an output without adding a cost or
 * a foreclosure is the thing to avoid; `minHolders` is a foreclosure by
 * construction, since the careers spent holding a working open are careers not
 * spent on anything else.
 *
 * ## The roster is counted in the currency the pipeline already spends
 *
 * A holder counts only if her instance would have contributed anyway — held in
 * a mind or a palace, at or above the mastery activation threshold, in a cell
 * the ruleset permits. Reusing `gatherEffects`' own gates rather than inventing
 * a second notion of "has it" is what stops a mage who cannot use a node from
 * nonetheless propping a ritual open with it.
 *
 * ## A holder's cell is her principal cell
 *
 * `minHolderCells` is `vision.md` §4b's *"not by twelve of one school"*. There
 * is no `school` entity anywhere in `content` or `state` — `docs/design/
 * anti-requisites.md` established that and declined to invent one — so the
 * reading here is the same one anti-requisites took: **a school is a cell**, and
 * a mage's school is the cell she holds the most usable instances in, ties
 * broken by the lowest node id she holds there so the answer never depends on
 * iteration order.
 *
 * Counting the *union* of the holders' cells was the obvious alternative and is
 * the wrong measurement: three mages who each know five cells span fifteen
 * between them whatever their training, so the floor would be satisfied by
 * every roster that could ever exist and would read as live while proving
 * nothing.
 */

import type { ContentId, SustainRecord } from '@mm/content';

import type { EffectSourceInstance } from './contribution.js';

/**
 * What a sustained node's condition currently reads.
 *
 * Three values rather than a boolean, because the two ways of not contributing
 * are not the same fact and a caller that folds them cannot tell a working that
 * is merely idle from one that can never run again. `CLAUDE.md`'s rule about
 * checkers is the same rule: prefer a third exit over folding it into "no".
 */
export type SustainState = 'holding' | 'lapsed' | 'extinguished';

/**
 * The question {@link gatherEffects} asks about a node that declares `sustain`.
 *
 * A parameter of the gather context rather than something this package can
 * answer for itself, for the reason `cellOf` is one: the roster is a fact about
 * the whole universe's knowledge and about a persisted extinction record, and
 * `rules-magic` may not reach for either. The coordinating layer owns both
 * halves and composes them.
 */
export interface SustainEvaluator {
  stateOf(nodeId: ContentId): SustainState;
}

/** One node's roster, as {@link sustainRoster} counts it. */
export interface SustainRoster {
  /** Distinct usable holders of the node. */
  readonly holders: number;
  /** Distinct principal cells among those holders. */
  readonly cells: number;
}

/** A holder, and the usable knowledge that decides her principal cell. */
export interface RosterHolder {
  /** The instance's `locationId` — a mage handle, or a palace's mage handle. */
  readonly holderId: number;
  readonly nodeId: ContentId;
}

/**
 * Counts the roster of every node, from instances that have already passed the
 * contribution gates.
 *
 * The input is deliberately the *usable* instances rather than all of them: the
 * caller applies location, mastery and legality once, and this function has no
 * way to disagree with that answer. Same reason `EffectContribution` carries no
 * `legal` flag — a second place to ask is a second place to answer differently.
 */
export function sustainRoster(
  usable: Iterable<EffectSourceInstance & { readonly locationId: number }>,
  cellOf: (nodeId: ContentId) => number,
): ReadonlyMap<ContentId, SustainRoster> {
  // holder -> cell -> count, and holder -> cell -> lowest node id seen (the tie-break).
  const byHolder = new Map<number, Map<number, { count: number; lowestNode: ContentId }>>();
  const holdersOfNode = new Map<ContentId, Set<number>>();

  for (const instance of usable) {
    const cell = cellOf(instance.nodeId);
    let cells = byHolder.get(instance.locationId);
    if (cells === undefined) {
      cells = new Map();
      byHolder.set(instance.locationId, cells);
    }
    const tally = cells.get(cell);
    if (tally === undefined) cells.set(cell, { count: 1, lowestNode: instance.nodeId });
    else {
      tally.count += 1;
      if (instance.nodeId < tally.lowestNode) tally.lowestNode = instance.nodeId;
    }

    let holders = holdersOfNode.get(instance.nodeId);
    if (holders === undefined) {
      holders = new Set();
      holdersOfNode.set(instance.nodeId, holders);
    }
    holders.add(instance.locationId);
  }

  const principal = new Map<number, number>();
  for (const [holderId, cells] of byHolder) {
    let bestCell = -1;
    let bestCount = -1;
    let bestNode = Number.MAX_SAFE_INTEGER;
    for (const [cell, tally] of cells) {
      if (
        tally.count > bestCount ||
        (tally.count === bestCount && tally.lowestNode < bestNode) ||
        (tally.count === bestCount && tally.lowestNode === bestNode && cell < bestCell)
      ) {
        bestCell = cell;
        bestCount = tally.count;
        bestNode = tally.lowestNode;
      }
    }
    principal.set(holderId, bestCell);
  }

  const out = new Map<ContentId, SustainRoster>();
  for (const [nodeId, holders] of holdersOfNode) {
    const cells = new Set<number>();
    for (const holderId of holders) {
      const cell = principal.get(holderId);
      if (cell !== undefined) cells.add(cell);
    }
    out.set(nodeId, { holders: holders.size, cells: cells.size });
  }
  return out;
}

/** Whether a roster meets an authored condition. Pure, and the only reading of it. */
export function conditionMet(sustain: SustainRecord, roster: SustainRoster | undefined): boolean {
  if (roster === undefined) return false;
  if (roster.holders < sustain.minHolders) return false;
  if (sustain.minHolderCells !== undefined && roster.cells < sustain.minHolderCells) return false;
  return true;
}
