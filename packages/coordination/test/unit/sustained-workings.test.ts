/*
 * Multiverse Mages — lighting, lapsing and extinguishing a sustained working.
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
 * The transition, tested at the layer that writes it.
 *
 * `gatherEffects` is asked one question and stores nothing; everything that
 * makes `extinguish` mean anything lives here, and the two failures worth
 * naming in advance are both silent:
 *
 * - **extinguishing on discovery.** Reading "condition not met" as a lapse puts
 *   every `extinguish` working out on the tick it is researched, because a
 *   roster of three is not assembled by the first mage to derive the node. The
 *   run looks exactly like the rule functioning.
 * - **relighting.** A fire that goes out and comes back is a `suspend` working
 *   wearing `extinguish`'s label, and no assertion over one tick can tell them
 *   apart.
 *
 * Both are asserted below against real shipped content, searched for rather
 * than named, in the discipline `universe-effects.test.ts` documents.
 */

import { describe, expect, it } from 'vitest';

import { createState } from '@mm/sim-core';
import type { SimState } from '@mm/sim-core';
import type { Ruleset } from '@mm/state';
import {
  GRID_FORM_COUNT,
  GRID_TECHNIQUE_COUNT,
  KNOWLEDGE_INSTANCE,
  LOCATION_KIND,
  SUSTAINED_WORKING,
  attachRecord,
  collectRecords,
  defineWorldStateSchema,
} from '@mm/state';
import { MASTERY_ACTIVATION_THRESHOLD } from '@mm/rules-magic';

import { settleSustainedWorkings, universeEconomyBonuses, universeEffectIndex } from '../../src/index.js';
import { catalogAndCells, registry } from './world-fixtures.js';

function permissiveRuleset(): Ruleset {
  return {
    permittedTechniques: (1 << GRID_TECHNIQUE_COUNT) - 1,
    permittedForms: (1 << GRID_FORM_COUNT) - 1,
    edicts: [],
  };
}

function deps(ruleset: Ruleset = permissiveRuleset()) {
  return { registry: registry(), cells: catalogAndCells().cells, ruleset };
}

function bareState(rootSeed: number): SimState {
  return createState({
    rootSeed,
    schema: defineWorldStateSchema(),
    contentRevision: registry().contentRevision,
  });
}

/** Every shipped node carrying a sustain condition, with its interned id. */
function sustained() {
  return registry().nodes.filter((node) => node.record.sustain !== undefined);
}

/** The single-holder, extinguishing node the shipped set authors. */
function extinguishable() {
  const found = sustained().find(
    (node) => node.record.sustain?.onLapse === 'extinguish' && node.record.sustain.minHolders === 1,
  );
  if (found === undefined) {
    throw new Error('node.json declares no single-holder extinguishing working; content moved');
  }
  return found;
}

/** The collective, suspending node the shipped set authors. */
function collective() {
  const found = sustained().find(
    (node) => node.record.sustain?.onLapse === 'suspend' && node.record.sustain.minHolders > 1,
  );
  if (found === undefined) {
    throw new Error('node.json declares no collective suspending working; content moved');
  }
  return found;
}

function hold(state: SimState, nodeId: number, holderId: number, tick = 0): void {
  const instance = state.entities.create();
  attachRecord(state, KNOWLEDGE_INSTANCE, instance, {
    nodeId,
    locationKind: LOCATION_KIND.mind,
    locationId: holderId,
    acquiredTick: tick,
    mastery: MASTERY_ACTIVATION_THRESHOLD,
  });
}

function rowFor(state: SimState, nodeId: number) {
  return collectRecords(state, SUSTAINED_WORKING).find((entry) => entry.row.nodeId === nodeId)?.row;
}

describe('a working that has never held', () => {
  it('does not extinguish on the tick it is discovered', () => {
    // The failure this whole component exists to prevent. A collective working
    // needs three holders; the mage who derives it is one, and if "not met"
    // read as "lapsed" the working would be gone before anyone else learned it.
    const node = collective();
    const state = bareState(11);
    hold(state, node.contentId, 1);

    const settled = settleSustainedWorkings(state, 4, deps());

    expect(settled.stateOf(node.contentId)).toBe('lapsed');
    expect(settled.extinguished).toEqual([]);
    expect(rowFor(state, node.contentId)).toBeUndefined();
  });

  it('writes no row at all while nobody holds it', () => {
    const node = extinguishable();
    const state = bareState(12);

    const settled = settleSustainedWorkings(state, 7, deps());

    expect(settled.stateOf(node.contentId)).toBe('lapsed');
    expect(collectRecords(state, SUSTAINED_WORKING)).toEqual([]);
  });
});

describe('lighting and holding', () => {
  it('records the tick a working first held, once', () => {
    const node = extinguishable();
    const state = bareState(13);
    hold(state, node.contentId, 1);

    const first = settleSustainedWorkings(state, 5, deps());
    expect(first.stateOf(node.contentId)).toBe('holding');
    expect(first.lit).toContain(node.contentId);
    expect(rowFor(state, node.contentId)?.litTick).toBe(5);

    const second = settleSustainedWorkings(state, 6, deps());
    expect(second.lit).toEqual([]);
    expect(rowFor(state, node.contentId)?.litTick).toBe(5);
    expect(collectRecords(state, SUSTAINED_WORKING).length).toBe(1);
  });

  it('counts only holders whose instance could have contributed anyway', () => {
    // Three copies, one of them in a book and one below the activation
    // threshold. A shelf is not a caster, and neither is a mage who has read
    // the thing once — these are `gatherEffects`' own gates, asked here so that
    // a roster cannot be padded with knowledge that does nothing.
    const node = collective();
    const state = bareState(14);
    hold(state, node.contentId, 1);

    const book = state.entities.create();
    attachRecord(state, KNOWLEDGE_INSTANCE, book, {
      nodeId: node.contentId,
      locationKind: LOCATION_KIND.library,
      locationId: 90,
      acquiredTick: 0,
      mastery: 1024,
    });
    const novice = state.entities.create();
    attachRecord(state, KNOWLEDGE_INSTANCE, novice, {
      nodeId: node.contentId,
      locationKind: LOCATION_KIND.mind,
      locationId: 2,
      acquiredTick: 0,
      mastery: MASTERY_ACTIVATION_THRESHOLD - 1,
    });

    expect(settleSustainedWorkings(state, 3, deps()).stateOf(node.contentId)).toBe('lapsed');
  });
});

describe('going out', () => {
  it('extinguishes on the lapse, and stays out when the roster returns', () => {
    const node = extinguishable();
    const state = bareState(15);
    hold(state, node.contentId, 1);

    expect(settleSustainedWorkings(state, 5, deps()).stateOf(node.contentId)).toBe('holding');

    // The faculty dies.
    for (const entry of collectRecords(state, KNOWLEDGE_INSTANCE)) {
      state.entities.destroy(entry.handle);
    }
    const out = settleSustainedWorkings(state, 6, deps());
    expect(out.stateOf(node.contentId)).toBe('extinguished');
    expect(out.extinguished).toContain(node.contentId);
    expect(rowFor(state, node.contentId)?.extinguishedTick).toBe(6);

    // A later generation learns it from the books. The node is known again and
    // the fire is not: this is the assertion `extinguish` exists to make, and
    // no single-tick test can make it.
    hold(state, node.contentId, 2);
    hold(state, node.contentId, 3);
    const later = settleSustainedWorkings(state, 40, deps());
    expect(later.stateOf(node.contentId)).toBe('extinguished');
    expect(later.lit).toEqual([]);
    expect(rowFor(state, node.contentId)?.extinguishedTick).toBe(6);
  });

  it('suspends rather than extinguishes where the content says so, and resumes', () => {
    const node = collective();
    const sustain = node.record.sustain;
    if (sustain === undefined) throw new Error('unreachable');
    const state = bareState(16);

    // A roster large enough on both floors: holders drawn from two schools,
    // which is what `minHolderCells` asks for.
    const others = registry()
      .nodes.filter((entry) => catalogAndCells().cells.cellOf(entry.contentId) !== catalogAndCells().cells.cellOf(node.contentId))
      .slice(0, 1);
    const stray = others[0];
    if (stray === undefined) throw new Error('content declares one cell only');

    for (let holder = 1; holder <= sustain.minHolders; holder += 1) {
      hold(state, node.contentId, holder);
    }
    // One of them is principally of another school.
    hold(state, stray.contentId, 1);
    hold(state, stray.contentId, 1);

    expect(settleSustainedWorkings(state, 9, deps()).stateOf(node.contentId)).toBe('holding');

    const last = collectRecords(state, KNOWLEDGE_INSTANCE).filter(
      (entry) => entry.row.nodeId === node.contentId,
    )[0];
    if (last === undefined) throw new Error('unreachable');
    state.entities.destroy(last.handle);

    const lapsed = settleSustainedWorkings(state, 10, deps());
    expect(lapsed.stateOf(node.contentId)).toBe('lapsed');
    expect(lapsed.extinguished).toEqual([]);
    expect(rowFor(state, node.contentId)?.extinguishedTick).toBe(0);

    // A replacement is trained, and she has to come from the other school —
    // three mages of one account are still twelve of one school, however many
    // of them there are. That is `minHolderCells` doing the work it was
    // authored to do, and it is why this line needs two instances and not one.
    hold(state, node.contentId, 8);
    hold(state, stray.contentId, 8);
    hold(state, stray.contentId, 8);
    expect(settleSustainedWorkings(state, 11, deps()).stateOf(node.contentId)).toBe('holding');
  });
});

describe('nodes with no condition', () => {
  it('are never asked about and never get a row', () => {
    const state = bareState(17);
    const plain = registry().nodes.find((node) => node.record.sustain === undefined);
    if (plain === undefined) throw new Error('every node declares a sustain condition');
    hold(state, plain.contentId, 1);

    const settled = settleSustainedWorkings(state, 3, deps());
    expect(settled.stateOf(plain.contentId)).toBe('holding');
    expect(settled.states.has(plain.contentId)).toBe(false);
    expect(collectRecords(state, SUSTAINED_WORKING)).toEqual([]);
  });
});

describe('the wire to the economy', () => {
  it('withholds a lapsed working\'s yield and pays a holding one', () => {
    // The end-to-end claim, and the one the balance gates cannot make: the
    // shipped gates measure knowledge and population, and both sustained nodes
    // carry economic primitives, so a gate delta of zero says nothing either
    // way about whether the gate bites. This says it directly.
    const node = extinguishable();
    const index = universeEffectIndex(registry());
    const cells = catalogAndCells().cells;

    const holdingState = bareState(21);
    hold(holdingState, node.contentId, 1);
    const holding = settleSustainedWorkings(holdingState, 5, deps());
    expect(holding.stateOf(node.contentId)).toBe('holding');
    const paid = universeEconomyBonuses(holdingState, {
      index,
      cells,
      ruleset: permissiveRuleset(),
      sustain: holding,
    });
    expect(paid.contributingNodes).toBeGreaterThan(0);

    // The same universe, one tick after the last holder died. The instance is
    // gone, so this is really a statement about the *next* mage to learn it.
    const outState = bareState(22);
    hold(outState, node.contentId, 1);
    settleSustainedWorkings(outState, 5, deps());
    for (const entry of collectRecords(outState, KNOWLEDGE_INSTANCE)) {
      outState.entities.destroy(entry.handle);
    }
    settleSustainedWorkings(outState, 6, deps());
    hold(outState, node.contentId, 2);
    const relearned = settleSustainedWorkings(outState, 7, deps());
    expect(relearned.stateOf(node.contentId)).toBe('extinguished');

    const withheld = universeEconomyBonuses(outState, {
      index,
      cells,
      ruleset: permissiveRuleset(),
      sustain: relearned,
    });
    expect(withheld.contributingNodes).toBe(0);
    expect(withheld.buildRate).toEqual([]);
  });
});
