/*
 * Multiverse Mages — W18: how deep does a universe actually get, by species?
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
 * W15's instrument reports which node *ids* a run ends holding. The
 * `depthCeiling` question is about **tiers**, and a tier histogram is one join
 * away — `catalog.node(id).tier` — so this tool is that join and nothing else.
 *
 * It runs the same coordinate grid `tools/w15/run-arm.mjs` runs, so a reading
 * here and a reading there are the same universes.
 *
 *     node tools/w18/depth-probe.mjs --strategies archivist --masks 16 \
 *       --replicates 6 --ticks 2400 --out .w18/human
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { content, runOne } from '../w15/composition.mjs';

/**
 * The W15 coordinate grid, **copied rather than imported**: `run-arm.mjs` calls
 * its own `main()` at module scope, so importing it runs a whole arm as a side
 * effect of asking for three constants. Copied constants that drift are a real
 * hazard, so they are stated here in full: if these three ever disagree with
 * `run-arm.mjs`, the two tools stop describing the same universes.
 *
 */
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

/** Distinct nodes held at each tier, index 0 = tier 1, seven long. */
function tierHistogram(nodeIds, catalog) {
  const counts = Array.from({ length: 7 }, () => 0);
  for (const id of nodeIds) {
    const tier = catalog.node(id)?.tier;
    if (tier === undefined) continue;
    counts[tier - 1] += 1;
  }
  return counts;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const strategies = (args.strategies ?? 'archivist,passive-control').split(',').filter(Boolean);
  const replicates = Number(args.replicates ?? 6);
  const worldTickCap = Number(args.ticks ?? 2400);
  const masks = (args.masks ?? '').split(',').filter(Boolean).map(Number);
  const out = args.out ?? '.w18/depth';

  const resolved = content();
  const catalog = resolved.deps.catalog;
  mkdirSync(out, { recursive: true });

  const maskLevels = masks.length > 0 ? masks : [undefined];
  const rows = [];

  for (const strategyId of strategies) {
    for (const mask of maskLevels) {
      for (const cell of CELLS) {
        for (let replicateIndex = 0; replicateIndex < replicates; replicateIndex += 1) {
          const options =
            mask === undefined
              ? { ...cell.options }
              : { ...cell.options, foundingSpeciesMask: mask };
          const run = runOne({
            content: resolved,
            strategyId,
            coordinates: {
              rootSeed: ROOT_SEED,
              sweepId: SWEEP_ID,
              cellIndex: cell.cellIndex,
              replicateIndex,
            },
            options,
            worldTickCap,
          });
          const byTier = tierHistogram(run.terminal.nodeIds, catalog);
          let maxTier = 0;
          byTier.forEach((n, i) => {
            if (n > 0) maxTier = i + 1;
          });
          const row = {
            strategyId,
            mask: mask ?? null,
            cellIndex: cell.cellIndex,
            replicateIndex,
            ticksRun: run.ticksRun,
            terminalReason: run.terminalReason,
            nodes: run.terminal.nodeIds.length,
            byTier,
            maxTier,
          };
          rows.push(row);
          process.stderr.write(
            `${strategyId} mask=${String(mask)} cell=${String(cell.cellIndex)} ` +
              `rep=${String(replicateIndex)} nodes=${String(row.nodes)} ` +
              `maxTier=${String(maxTier)} byTier=[${byTier.join(',')}]\n`,
          );
        }
      }
    }
  }

  const path = join(out, `depth-probe.json`);
  writeFileSync(path, `${JSON.stringify({ rows }, null, 1)}\n`);
  process.stderr.write(`wrote ${path}\n`);
}

main();
