/*
 * Multiverse Mages — settling the standing conditions that hold workings open.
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
 * ## Why this is a coordinating layer and not part of `gatherEffects`
 *
 * `gather.ts` says of itself that instances are *read and never written*, and
 * that is not a stylistic rule — it is what lets the same function serve a
 * memoized per-state read, a raid, and a test fixture without any of them
 * disagreeing about whether the world moved. A lapse, though, has to be
 * *recorded*: the whole point of `extinguish` is that a fire which has gone out
 * stays out, and nothing about the tick it went out in is recoverable from the
 * next tick's roster.
 *
 * So the transition lives here, on the world clock, and `rules-magic` is handed
 * only the answer. The split is the same one `contracts.md` §5 draws everywhere
 * else: rules compute, the coordinating layer owns the state both halves touch.
 *
 * ## Two states, because one would extinguish everything on discovery
 *
 * A working is only *lapsed* if it once *held*. Reading "condition not met" as
 * a lapse would put out every `extinguish` working on the tick it was
 * discovered — a node is researched by one mage, the roster needed is twelve,
 * and the working is gone before the university has finished writing it down.
 * That failure is silent and looks exactly like the rule functioning, which is
 * why `SUSTAINED_WORKING` persists `litTick` rather than deriving anything.
 *
 * ## Order within the tick
 *
 * Settle before anything reads effects. The evaluator returned here is what
 * `universeEconomyBonuses` gathers under, so a working that lapsed this tick
 * stops paying this tick rather than next — otherwise the last month of a dead
 * faculty's fire is free, and a strategy that lets a roster oscillate around
 * the threshold collects it every other month.
 */

import type { ContentId, ContentRegistry, SustainRecord } from '@mm/content';
import type { SimState } from '@mm/sim-core';
import type { CellResolver, SustainEvaluator, SustainState } from '@mm/rules-magic';
import {
  CONTRIBUTING_LOCATION_KINDS,
  MASTERY_ACTIVATION_THRESHOLD,
  conditionMet,
  sustainRoster,
} from '@mm/rules-magic';
import type { Ruleset } from '@mm/state';
import {
  KNOWLEDGE_INSTANCE,
  SUSTAINED_WORKING,
  attachRecord,
  collectRecords,
  permits,
} from '@mm/state';

/** What {@link settleSustainedWorkings} reads. */
export interface SustainDeps {
  readonly registry: ContentRegistry;
  readonly cells: CellResolver;
  readonly ruleset: Ruleset;
}

/** One tick's answer, and the transitions it wrote. */
export interface SustainSettlement extends SustainEvaluator {
  /** Nodes whose working held for the first time this tick. */
  readonly lit: readonly ContentId[];
  /** Nodes whose working went out for good this tick. */
  readonly extinguished: readonly ContentId[];
  /** Every sustained node's state after settling, for observation and tests. */
  readonly states: ReadonlyMap<ContentId, SustainState>;
}

const NOTHING: ReadonlyMap<ContentId, SustainState> = new Map();

/** An evaluator for a content set that declares no sustain conditions at all. */
export const NO_SUSTAINED_WORKINGS: SustainSettlement = {
  stateOf: () => 'holding',
  lit: [],
  extinguished: [],
  states: NOTHING,
};

/**
 * Advances every sustained working by one world tick, writing what changed.
 *
 * Returns the evaluator the rest of the tick must gather under. Nodes with no
 * `sustain` block are never asked about and never get a row: `stateOf` answers
 * `holding` for them, which is the behaviour the pipeline had before this
 * existed and the reading every one of the three hundred shipped nodes needs.
 */
export function settleSustainedWorkings(
  state: SimState,
  worldTick: number,
  deps: SustainDeps,
): SustainSettlement {
  const sustained = new Map<ContentId, SustainRecord>();
  for (const node of deps.registry.nodes) {
    const sustain = node.record.sustain;
    if (sustain === undefined) continue;
    sustained.set(node.contentId, sustain);
  }
  if (sustained.size === 0) return NO_SUSTAINED_WORKINGS;

  // The same four gates `gatherEffects` applies, applied once, here, so that a
  // mage who could not contribute the node cannot hold the ritual open with it.
  const usable: { nodeId: ContentId; locationKind: number; mastery: number; locationId: number }[] =
    [];
  for (const { row } of collectRecords(state, KNOWLEDGE_INSTANCE)) {
    if (!CONTRIBUTING_LOCATION_KINDS.has(row.locationKind)) continue;
    if (row.mastery < MASTERY_ACTIVATION_THRESHOLD) continue;
    if (!permits(deps.ruleset, deps.cells.cellOf(row.nodeId))) continue;
    usable.push({
      nodeId: row.nodeId,
      locationKind: row.locationKind,
      mastery: row.mastery,
      locationId: row.locationId,
    });
  }

  const rosters = sustainRoster(usable, (nodeId) => deps.cells.cellOf(nodeId));

  const rows = new Map<ContentId, { handle: number; litTick: number; extinguishedTick: number }>();
  for (const { handle, row } of collectRecords(state, SUSTAINED_WORKING)) {
    rows.set(row.nodeId, {
      handle,
      litTick: row.litTick,
      extinguishedTick: row.extinguishedTick,
    });
  }

  const states = new Map<ContentId, SustainState>();
  const lit: ContentId[] = [];
  const extinguished: ContentId[] = [];

  // Ascending node id, so the order transitions are written in is a fact about
  // the content set rather than about the entity store's destruction history.
  for (const [nodeId, record] of [...sustained].sort(([left], [right]) => left - right)) {
    const existing = rows.get(nodeId);

    if (existing !== undefined && existing.extinguishedTick !== 0) {
      states.set(nodeId, 'extinguished');
      continue;
    }

    const met = conditionMet(record, rosters.get(nodeId));

    if (met) {
      if (existing === undefined) {
        const handle = state.entities.create();
        attachRecord(state, SUSTAINED_WORKING, handle, {
          nodeId,
          litTick: worldTick,
          extinguishedTick: 0,
        });
        lit.push(nodeId);
      }
      states.set(nodeId, 'holding');
      continue;
    }

    // Not met. Never lit means nothing has lapsed — see the module note.
    if (existing === undefined) {
      states.set(nodeId, 'lapsed');
      continue;
    }

    if (record.onLapse === 'extinguish') {
      attachRecord(state, SUSTAINED_WORKING, existing.handle, {
        nodeId,
        litTick: existing.litTick,
        // `0` is §0's null convention on this column, so a lapse recorded at
        // world tick 0 would read back as "still burning". It cannot happen —
        // a row only exists from an earlier settle, and settles run once per
        // ascending tick — and the clamp is here so that if it ever does, the
        // failure is an off-by-one in the record rather than a fire that
        // silently relights.
        extinguishedTick: Math.max(worldTick, 1),
      });
      extinguished.push(nodeId);
      states.set(nodeId, 'extinguished');
      continue;
    }

    states.set(nodeId, 'lapsed');
  }

  return {
    stateOf: (nodeId) => states.get(nodeId) ?? 'holding',
    lit,
    extinguished,
    states,
  };
}
