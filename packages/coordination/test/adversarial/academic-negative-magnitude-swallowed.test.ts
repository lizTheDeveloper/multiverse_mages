/*
 * Multiverse Mages — adversarial: a signed magnitude that reaches the pipeline
 * and is silently discarded before it moves anything.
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
 * ## Why this test exists, and why it does not wait for the signed-magnitudes
 * branch to land
 *
 * `node.schema.json`'s `magnitude` is `minimum: 1` today, so no shipped node
 * can author a negative effect and this scenario cannot occur through the
 * normal content pipeline yet. But `academicRateBonuses`
 * (`packages/coordination/src/academic-effects.ts`) and its economy sibling
 * `universeEconomyBonuses` (`packages/coordination/src/universe-effects.ts`)
 * are ordinary TypeScript functions operating on a `ContentRegistry` that is
 * just a plain object at runtime — nothing stops a test (or, once the schema
 * changes, real authored content) from handing them a node whose effect
 * magnitude is negative. This test does exactly that, today, against the code
 * as it stands on `w/knowledge-rate-wire` — proving the defect exists in the
 * consumer *now*, independent of whether or when the schema is loosened.
 *
 * ## The defect
 *
 * `academic-effects.ts`'s per-contribution loop:
 *
 * ```
 * if (contribution.magnitude <= 0) continue;
 * ```
 *
 * and `universe-effects.ts`'s matching line:
 *
 * ```
 * if (contribution.magnitude > 0) buildRate.push(contribution.magnitude);
 * ```
 *
 * both treat "non-positive" as "no contribution" and silently drop it. The
 * comment beside the first only reasons about the case of an authored `0`
 * ("authored content saying 'nothing'") — there is no comment anywhere
 * reasoning about a negative value, because none was possible when this was
 * written. That silence is exactly the "two defensible readings" gap
 * `contracts.md` §3 exists to close for the *arithmetic* layer
 * (`packages/primitives`), and this consumer reintroduces the same class of
 * gap one layer up, in a place that arithmetic layer's own discipline cannot
 * see or fix.
 *
 * The reading the rest of the codebase has already committed to, at the
 * arithmetic layer, is that a negative magnitude is a real, active
 * contribution and sums by the same path as a positive one —
 * `packages/primitives/src/stacking.ts`'s `additive` is explicit: *"Negative
 * magnitudes (a debuff) sum by the same path as positive ones rather than
 * through a sign-dependent branch."* `maxOf` was deliberately fixed
 * (`stacking-order-and-overflow.test.ts`) so that an all-negative stack is not
 * silently discarded down to a phantom zero. `academicRateBonuses` disagrees
 * with both, silently, one layer up: it *is* a sign-dependent branch, and it
 * *does* discard a negative contribution down to nothing.
 *
 * ## Why this is a real, not a hypothetical, integration bug
 *
 * `docs/design/depth-as-institution.md` (commit `20cca4c`) already names
 * specific v1-adjacent nodes authors want to carry negative `research-rate`
 * (e.g. `rm-the-tenured-mind` at `-768 @universe`, `rm-the-standing-curriculum`
 * at `-256 @universe`) once the schema allows it. `check:consumption` would
 * report such a node as **consumed** — `academicEffectIndex` registers a node
 * the moment it has a personally-targeted effect naming an academic
 * primitive, before any sign check — while `academicRateBonuses` moves the
 * mage's actual rate by exactly nothing. That is the precise shape the
 * campaign brief names: *"authored content that reads as a rule and behaves
 * as a comment,"* except now it is invisible to the very check built to catch
 * it, because the check counts registration, not effect.
 *
 * This test constructs that scenario directly against `academicRateBonuses`,
 * bypassing only the JSON-schema gate (by mutating an in-memory registry
 * after `loadContent`, never by touching disk content), to show the consumer
 * itself already contains the swallow.
 */

import { describe, expect, it } from 'vitest';

import { loadContent, shippedContentSource } from '@mm/content';
import type { ContentRegistry } from '@mm/content';
import { TIME_MODE, createState } from '@mm/sim-core';
import type { EntityHandle, SimState } from '@mm/sim-core';
import {
  KNOWLEDGE_INSTANCE,
  LOCATION_KIND,
  MAGE,
  MAGE_ROLE,
  MATERIAL_STOCK,
  attachRecord,
  createUniverse,
} from '@mm/state';
import type { Ruleset } from '@mm/state';
import {
  MASTERY_MAX,
  MagicGrid,
  gatherEffects,
  createConsumptionRecorder,
} from '@mm/rules-magic';
import type { CellResolver, EffectSourceInstance } from '@mm/rules-magic';

import { academicEffectIndex, academicRateBonuses, defineWorldSimulation } from '../../src/index.js';
import { worldDeps } from '../unit/world-fixtures.js';

function permissiveRuleset(): Ruleset {
  return { permittedTechniques: (1 << 5) - 1, permittedForms: (1 << 14) - 1, edicts: [] };
}

/**
 * A fresh, independent registry (never the shared one other test files cache)
 * with one v1 `research-rate`-at-`self` node's magnitude flipped negative.
 *
 * Independence matters: mutating a shared, cached `ContentRegistry` in place
 * would corrupt every other test file that reads it in the same worker.
 */
function registryWithNegatedResearchRate(): {
  registry: ContentRegistry;
  nodeContentId: number;
  nodeId: string;
  originalMagnitude: number;
  negatedMagnitude: number;
} {
  const registry = loadContent(shippedContentSource());
  const v1CellIds = new Set(
    registry.cells.filter((entry) => entry.record.v1 === true).map((entry) => entry.record.id),
  );
  const found = registry.nodes.find(
    (entry) =>
      v1CellIds.has(entry.record.cell) &&
      entry.record.effects.some(
        (effect) => effect.primitive === 'research-rate' && effect.target === 'self',
      ),
  );
  if (found === undefined) {
    throw new Error(
      'no v1 node authors a self-targeted research-rate effect; the fixture this test relies on ' +
        'is gone, which is itself worth knowing but is not what this test is checking',
    );
  }
  const effect = found.record.effects.find(
    (candidate) => candidate.primitive === 'research-rate' && candidate.target === 'self',
  );
  if (effect === undefined) throw new Error('unreachable: filtered for exactly this above');

  const originalMagnitude = effect.magnitude;
  const negatedMagnitude = -Math.abs(originalMagnitude);
  // Mutating a plain runtime object. TypeScript's `readonly` is a compile-time
  // fiction here — the loaded registry is ordinary JSON-derived objects — and
  // that is exactly the gap this test is probing: nothing at the type layer or
  // the runtime layer stops a negative magnitude from reaching this consumer
  // once the JSON-schema gate (the only real enforcement today) is loosened.
  (effect as { magnitude: number }).magnitude = negatedMagnitude;

  return {
    registry,
    nodeContentId: found.contentId,
    nodeId: found.record.id,
    originalMagnitude,
    negatedMagnitude,
  };
}

/** A minimal state with one mage and nothing else, over a schema built from the shared shipped content. */
function oneMageState(): { state: SimState; mage: EntityHandle } {
  // `worldDeps`/`defineWorldSimulation` here are only a source of a `WorldSchema`
  // (component layout), which is content-structure-independent and safe to share
  // with the SHARED registry even though the state below is populated from the
  // INDEPENDENT, mutated one. Nothing about component *shape* differs between
  // the two registry instances — only one node's one field's sign does.
  const simulation = defineWorldSimulation(worldDeps(1));
  const state = createState({
    rootSeed: 0x0a1b_00e9,
    schema: simulation.schema,
    contentRevision: loadContent(shippedContentSource()).contentRevision,
  });

  const universe = createUniverse(state, {
    permittedTechniques: 0b11111,
    permittedForms: 0b11111111111111,
    edictBudget: 4,
    traditionId: 1,
    favor: 0,
    worship: 0,
    worshipTier: 0,
    prestige: 0,
    prestigeEarned: 0,
    terminalReason: 0,
    favorCap: 0,
    ascended: 0,
  });
  attachRecord(state, MATERIAL_STOCK, universe, { food: 1000 * 1024, stone: 1000 * 1024, vellum: 1000 * 1024 });

  const mage = state.entities.create();
  attachRecord(state, MAGE, mage, {
    speciesId: 1,
    birthTick: -1200,
    roleId: MAGE_ROLE.researcher,
    universityId: 0,
    curiosity: 512,
    ambition: 1024,
    caution: 1024,
    vigor: 1024,
    maxVigor: 1024,
    alive: 1,
  });

  return { state, mage };
}

describe('DEFECT: a negative-magnitude academic effect is gathered, then silently dropped', () => {
  it('gatherEffects hands back the negative contribution unmodified — the gate is downstream', () => {
    const { registry, nodeContentId, negatedMagnitude } = registryWithNegatedResearchRate();
    const cells: CellResolver = MagicGrid.from(registry);
    const instance: EffectSourceInstance = {
      nodeId: nodeContentId,
      locationKind: LOCATION_KIND.mind,
      mastery: MASTERY_MAX,
    };

    const contributions = gatherEffects([instance], {
      registry,
      ruleset: permissiveRuleset(),
      mode: TIME_MODE.world,
      cellOf: (id) => cells.cellOf(id),
    });

    const researchContribution = contributions.find((c) => c.primitiveId === 'research-rate');
    expect(researchContribution).toBeDefined();
    // The gather stage carries the authored sign through faithfully. Whatever
    // goes wrong below is not `gatherEffects`' doing.
    expect(researchContribution?.magnitude).toBe(negatedMagnitude);
    expect(negatedMagnitude).toBeLessThan(0);
  });

  it('RED — academicRateBonuses should carry a negative research-rate magnitude through, not drop it, for a mage who provably knows the node at full mastery', () => {
    const { registry, nodeContentId, negatedMagnitude } = registryWithNegatedResearchRate();
    const cells: CellResolver = MagicGrid.from(registry);
    const recorder = createConsumptionRecorder();
    const index = academicEffectIndex(registry, recorder);
    const { state, mage } = oneMageState();

    // The mage holds the node at her mind, at full mastery, in a permitted
    // cell — every gate `gatherEffects` checks is satisfied. If magnitude sign
    // did not matter, this contribution would appear in `researchRate(mage)`.
    const instance = state.entities.create();
    attachRecord(state, KNOWLEDGE_INSTANCE, instance, {
      nodeId: nodeContentId,
      locationKind: LOCATION_KIND.mind,
      locationId: mage,
      acquiredTick: 0,
      mastery: MASTERY_MAX,
    });

    const bonuses = academicRateBonuses(state, {
      index,
      cells,
      ruleset: permissiveRuleset(),
    });

    // `check:consumption` sees this as a real, node-driven registration: the
    // node was scanned and counted the moment it declared a personally-targeted
    // academic primitive, before any sign was consulted.
    const registration = recorder
      .registrations()
      .find((entry) => entry.primitiveId === 'research-rate');
    expect(registration?.kind).toBe('node');
    expect(registration?.nodeCount).toBeGreaterThan(0);

    // The behaviour this asserts is the one the rest of the codebase has
    // already committed to at the arithmetic layer: `additive()`'s own doc
    // comment says a negative magnitude "sums by the same path as positive
    // ones rather than through a sign-dependent branch," and `maxOf` was
    // deliberately fixed so an all-negative stack is not silently discarded
    // to a phantom zero. A mage who provably knows a castable, mastered,
    // legally-permitted node carrying a research-rate effect should have that
    // effect's magnitude — sign included — reach her rate. It currently does
    // not: `academicRateBonuses`' `if (contribution.magnitude <= 0) continue;`
    // (packages/coordination/src/academic-effects.ts) drops it before it is
    // ever handed to `stackMagnitudes`, silently. That is the defect. This
    // assertion is RED against the code as it stands on `w/knowledge-rate-wire`
    // (and will stay red until either the filter is changed to `=== 0` — the
    // only case its own comment actually reasons about — or the design
    // deliberately excludes personally-authored costs from this primitive,
    // recorded as such rather than left as an accidental sign check).
    //
    // `check:consumption` cannot see this: it already reports `research-rate`
    // as consumed via `coordination/academic-effects.academicRateBonuses`
    // with a positive node count, because registration happens at
    // `academicEffectIndex`'s node scan — before any sign is consulted (see
    // the assertion above). A node exactly like the ones
    // `docs/design/depth-as-institution.md` (commit `20cca4c`) lists as
    // author intent — e.g. `rm-the-tenured-mind`'s `research-rate -768
    // @universe` — would authoring-validate, register, and pass the
    // consumption check, while moving no mage's rate at all.
    expect(bonuses.researchRate(mage)).toEqual([negatedMagnitude]);
  });
});
