/*
 * Multiverse Mages — the standing conditions that hold a working open.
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
 * The fifth gather gate, and the roster arithmetic behind it.
 *
 * Written as a search over loaded content for the reason `effect-fixtures.ts`
 * gives: the two nodes that carry a `sustain` block today are a content
 * judgement and will move, and a test naming one would go red on a rename while
 * saying nothing about whether the gate works.
 */

import { describe, expect, it } from 'vitest';

import type { ContentId, NodeRecord } from '@mm/content';
import { TIME_MODE } from '@mm/sim-core';
import { LOCATION_KIND } from '@mm/state';

import type { EffectSourceInstance, SustainState } from '../../src/effects/index.js';
import {
  MASTERY_ACTIVATION_THRESHOLD,
  conditionMet,
  gatherEffects,
  sustainRoster,
} from '../../src/effects/index.js';
import { permissiveRuleset, shippedRegistry } from './effect-fixtures.js';

/** Every shipped node declaring a sustain condition, with its interned id. */
function sustainedNodes(): { contentId: ContentId; record: NodeRecord }[] {
  return shippedRegistry()
    .nodes.filter((node) => node.record.sustain !== undefined)
    .map((node) => ({ contentId: node.contentId, record: node.record }));
}

function cellOf(nodeId: ContentId): number {
  const registry = shippedRegistry();
  const node = registry.node(nodeId);
  if (node === undefined) throw new RangeError(`no node ${String(nodeId)}`);
  return registry.intern('cell', node.cell);
}

function held(nodeId: ContentId, locationId: number): EffectSourceInstance & { locationId: number } {
  return {
    nodeId,
    locationKind: LOCATION_KIND.mind,
    mastery: MASTERY_ACTIVATION_THRESHOLD,
    locationId,
  };
}

const ALWAYS: { stateOf: (nodeId: ContentId) => SustainState } = { stateOf: () => 'holding' };

describe('shipped content proves the sustain vocabulary is live', () => {
  it('authors at least one node per lapse policy and one cell floor', () => {
    // The obligation `schema-constraint-liveness` imposes, asserted here in the
    // terms the design uses rather than in the terms the schema walk does: a
    // vocabulary nothing instantiates is decoration, and both halves of
    // `onLapse` are load-bearing in opposite directions.
    const nodes = sustainedNodes();
    expect(nodes.length).toBeGreaterThan(0);

    const policies = new Set(nodes.map((node) => node.record.sustain?.onLapse));
    expect([...policies].sort()).toEqual(['extinguish', 'suspend']);
    expect(nodes.some((node) => node.record.sustain?.minHolderCells !== undefined)).toBe(true);
  });

  it('declares only primitives whose consumer actually gathers', () => {
    // The gate lives in `gatherEffects`, and two world-scale, node-driven
    // consumers do not go through it: `worship-yield` is spent in
    // `coordination/src/god/system.ts`'s `yieldSources`, gated on
    // `knowledge.instanceCount(nodeId) > 0` alone, and `portal` is a presence
    // check over held nodes in `god/interventions.ts`. Read on this branch, not
    // taken from a document.
    //
    // A sustain condition on either would pass the loader — both are
    // world-scale — and then be silently ignored, which is the "reads as a rule
    // and behaves as a comment" failure `check:consumption` exists to name. The
    // limitation is recorded in docs/design/effect-sustain.md and the wiring is
    // the author's call; this pin is what stops it being crossed by accident in
    // the meantime.
    const gathered = new Set(['build-rate', 'resource-yield']);
    for (const node of sustainedNodes()) {
      for (const effect of node.record.effects) {
        expect(gathered.has(effect.primitive)).toBe(true);
      }
    }
  });

  it('declares only world-scale effects, which is what keeps raids out of it', () => {
    const registry = shippedRegistry();
    for (const node of sustainedNodes()) {
      for (const effect of node.record.effects) {
        const primitive = registry.primitives.find((entry) => entry.record.id === effect.primitive);
        expect(primitive?.record.scale).toBe('world');
      }
    }
  });
});

describe('the fifth gate', () => {
  it('drops every effect of a node whose condition is not holding', () => {
    const node = sustainedNodes()[0];
    if (node === undefined) throw new Error('shipped content declares no sustained node');

    const instances = [held(node.contentId, 1)];
    const context = {
      registry: shippedRegistry(),
      ruleset: permissiveRuleset(),
      mode: TIME_MODE.world,
      cellOf,
    };

    const holding = gatherEffects(instances, { ...context, sustain: ALWAYS });
    expect(holding.length).toBe(node.record.effects.length);

    for (const state of ['lapsed', 'extinguished'] as const) {
      const gathered = gatherEffects(instances, { ...context, sustain: { stateOf: () => state } });
      expect(gathered).toEqual([]);
    }
  });

  it('refuses to guess when no evaluator is supplied', () => {
    // Neither default is safe and both are invisible at the call site, so the
    // only correct behaviour is to be loud. See `gather.ts`.
    const node = sustainedNodes()[0];
    if (node === undefined) throw new Error('shipped content declares no sustained node');

    expect(() =>
      gatherEffects([held(node.contentId, 1)], {
        registry: shippedRegistry(),
        ruleset: permissiveRuleset(),
        mode: TIME_MODE.world,
        cellOf,
      }),
    ).toThrow(/sustain condition/);
  });

  it('leaves unsustained nodes alone, evaluator or not', () => {
    const registry = shippedRegistry();
    const plain = registry.nodes.find(
      (node) =>
        node.record.sustain === undefined &&
        node.record.effects.some((effect) => {
          const primitive = registry.primitives.find((entry) => entry.record.id === effect.primitive);
          return primitive?.record.scale === 'world';
        }),
    );
    if (plain === undefined) throw new Error('shipped content declares no unsustained world node');

    const context = {
      registry,
      ruleset: permissiveRuleset(),
      mode: TIME_MODE.world,
      cellOf,
    };
    const without = gatherEffects([held(plain.contentId, 1)], context);
    const refusing = gatherEffects([held(plain.contentId, 1)], {
      ...context,
      sustain: { stateOf: () => 'extinguished' as SustainState },
    });
    expect(without.length).toBeGreaterThan(0);
    expect(refusing).toEqual(without);
  });
});

describe('the roster', () => {
  it('counts distinct holders, not instances', () => {
    const node = sustainedNodes()[0];
    if (node === undefined) throw new Error('shipped content declares no sustained node');

    // One mage, two copies of the same working. A memory palace and a mind is
    // the reachable version of this, and it is emphatically one caster.
    const roster = sustainRoster([held(node.contentId, 1), held(node.contentId, 1)], cellOf);
    expect(roster.get(node.contentId)?.holders).toBe(1);
  });

  it("reads a holder's school as her principal cell, not as the union of her cells", () => {
    const registry = shippedRegistry();
    const node = sustainedNodes().find((entry) => entry.record.sustain?.minHolderCells !== undefined);
    if (node === undefined) throw new Error('shipped content declares no cell floor');

    // Two mages, each of whom also studies a second cell. Under a union reading
    // this roster spans three cells and the floor is met; under the principal
    // reading both mages are of the same school and it is not. The second is
    // the measurement `sustain.ts` argues for.
    const ownCell = cellOf(node.contentId);
    const elsewhere = registry.nodes.filter(
      (entry) => cellOf(entry.contentId) !== ownCell && entry.contentId !== node.contentId,
    );
    const strays = elsewhere.slice(0, 2);
    expect(strays.length).toBe(2);

    const sameSchool = sustainRoster(
      [
        held(node.contentId, 1),
        held(node.contentId, 1),
        held(node.contentId, 2),
        held(node.contentId, 2),
        held(strays[0]?.contentId ?? 0, 1),
        held(strays[1]?.contentId ?? 0, 2),
      ],
      cellOf,
    );
    expect(sameSchool.get(node.contentId)?.holders).toBe(2);
    expect(sameSchool.get(node.contentId)?.cells).toBe(1);
  });

  it('is met only when both floors are', () => {
    const sustain = { minHolders: 3, minHolderCells: 2, onLapse: 'suspend' } as const;
    expect(conditionMet(sustain, undefined)).toBe(false);
    expect(conditionMet(sustain, { holders: 2, cells: 2 })).toBe(false);
    expect(conditionMet(sustain, { holders: 3, cells: 1 })).toBe(false);
    expect(conditionMet(sustain, { holders: 3, cells: 2 })).toBe(true);
  });
});
