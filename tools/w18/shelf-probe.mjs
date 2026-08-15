/*
 * Multiverse Mages — W18: what a library actually ends up holding, by tier.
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
 * The institutional depth lift is a threshold on *distinct nodes at one tier on
 * one shelf*. A threshold nobody reaches is a wall with extra steps, and a
 * threshold everybody reaches is not an institution. So the number has to be
 * chosen against a measured distribution rather than against an intuition, and
 * this is the measurement.
 *
 * A separate tool rather than an option on `tools/w15/composition.mjs`, on that
 * file's own principle: it is one instrument for one question and a second
 * question gets a second instrument.
 *
 *     node tools/w18/shelf-probe.mjs --strategies archivist --masks 16 --replicates 3
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { defineWorld } from '../../packages/sim-core/dist/index.js';
import { KNOWLEDGE_INSTANCE, LOCATION_KIND, UNIVERSITY, collectRecords } from '../../packages/state/dist/index.js';
import { defineWorldSimulation } from '../../packages/coordination/dist/index.js';
import { createSession } from '../../packages/agent-api/dist/index.js';
import {
  BOT_POOL_REGISTRY,
  adaptAgentSession,
  deriveRunSeed,
  policiesForRun,
  runEpisode,
} from '../../packages/mc-harness/dist/index.js';
import {
  REFERENCE_SCENARIO_ID,
  buildReferenceState,
  referenceContent,
  referenceOptions,
} from '../../packages/scenario/dist/index.js';
const SWEEP_ID = 'w15-dimensionality-v1';
const ROOT_SEED = 20260811;
const CELLS = Object.freeze([
  { cellIndex: 0, options: { cohortSize: 4, foundingNodes: 1 } },
  { cellIndex: 3, options: { cohortSize: 12, foundingNodes: 4 } },
]);

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    if (typeof key !== 'string' || !key.startsWith('--')) continue;
    args[key.slice(2)] = argv[i + 1];
  }
  return args;
}

/** Distinct nodes per tier, per library, off one state. */
function shelvesOf(state, catalog) {
  const byLibrary = new Map();
  for (const { row } of collectRecords(state, KNOWLEDGE_INSTANCE)) {
    if (row.locationKind !== LOCATION_KIND.library) continue;
    let entry = byLibrary.get(row.locationId);
    if (entry === undefined) {
      entry = { seen: new Set(), byTier: Array.from({ length: 7 }, () => 0), instances: 0 };
      byLibrary.set(row.locationId, entry);
    }
    entry.instances += 1;
    if (entry.seen.has(row.nodeId)) continue;
    entry.seen.add(row.nodeId);
    const tier = catalog.node(row.nodeId)?.tier;
    if (tier !== undefined) entry.byTier[tier - 1] += 1;
  }
  let universities = 0;
  for (const { row } of collectRecords(state, UNIVERSITY)) {
    if (row.libraryId !== 0) universities += 1;
  }
  return {
    universities,
    libraries: [...byLibrary.entries()]
      .sort(([a], [b]) => a - b)
      .map(([id, e]) => ({ id, byTier: e.byTier, distinct: e.seen.size, instances: e.instances })),
  };
}

function runOne(input) {
  const { content, strategyId, coordinates, options, worldTickCap, catalog } = input;
  const runSeed = deriveRunSeed(coordinates);
  const simulation = defineWorldSimulation(content.deps);
  let liveState;
  const schema = defineWorld({
    components: simulation.schema.components,
    systems: [
      ...simulation.schema.systems,
      {
        name: 'w18-shelf-probe',
        run(ctx) {
          liveState = ctx.state;
        },
      },
    ],
    ...(simulation.schema.maxSlots === undefined ? {} : { maxSlots: simulation.schema.maxSlots }),
  });
  const scenario = {
    scenarioId: REFERENCE_SCENARIO_ID,
    catalogue: content.catalogue,
    create: (seed, config) =>
      buildReferenceState({ runSeed: seed, options: referenceOptions(config), content, schema }),
  };
  const raw = createSession({ scenario, agentSlotIndex: 0, strategyId });
  const episode = runEpisode({
    session: adaptAgentSession(raw),
    runSeed,
    scenarioConfig: { worldTickCap, options },
    policies: policiesForRun({ registry: BOT_POOL_REGISTRY, strategies: [strategyId], runSeed }),
    worldTickCap,
  });
  return {
    ticksRun: episode.ticksRun,
    terminalReason: episode.terminalReason,
    ...(liveState === undefined ? { universities: 0, libraries: [] } : shelvesOf(liveState, catalog)),
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const strategies = (args.strategies ?? 'archivist').split(',').filter(Boolean);
  const replicates = Number(args.replicates ?? 3);
  const worldTickCap = Number(args.ticks ?? 2400);
  const masks = (args.masks ?? '').split(',').filter(Boolean).map(Number);
  const out = args.out ?? '.w18/shelf';

  const content = referenceContent();
  const catalog = content.deps.catalog;
  mkdirSync(out, { recursive: true });

  const rows = [];
  for (const strategyId of strategies) {
    for (const mask of masks.length > 0 ? masks : [undefined]) {
      for (const cell of CELLS) {
        for (let replicateIndex = 0; replicateIndex < replicates; replicateIndex += 1) {
          const options =
            mask === undefined ? { ...cell.options } : { ...cell.options, foundingSpeciesMask: mask };
          const run = runOne({
            content,
            strategyId,
            coordinates: {
              rootSeed: ROOT_SEED,
              sweepId: SWEEP_ID,
              cellIndex: cell.cellIndex,
              replicateIndex,
            },
            options,
            worldTickCap,
            catalog,
          });
          const best = Array.from({ length: 7 }, (_, t) =>
            run.libraries.reduce((m, l) => Math.max(m, l.byTier[t]), 0),
          );
          rows.push({ strategyId, mask: mask ?? null, ...cell, replicateIndex, ...run, best });
          process.stderr.write(
            `${strategyId} mask=${String(mask)} cell=${String(cell.cellIndex)} rep=${String(
              replicateIndex,
            )} libs=${String(run.libraries.length)} deepestShelfByTier=[${best.join(',')}]\n`,
          );
        }
      }
    }
  }
  const path = join(out, 'shelf-probe.json');
  writeFileSync(path, `${JSON.stringify({ rows }, null, 1)}\n`);
  process.stderr.write(`wrote ${path}\n`);
}

main();
