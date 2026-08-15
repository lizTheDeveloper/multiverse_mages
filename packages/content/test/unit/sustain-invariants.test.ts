/*
 * Multiverse Mages — the three things a sustain block must satisfy.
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
 * Each of these is a graph-phase check rather than a schema keyword, because
 * each is a relation between two authored values or between a node and the
 * primitive registry. A schema cannot see any of them, and all three describe
 * content that would load cleanly and then behave as a working that quietly
 * never functions — the shape `contracts.md` §2 opens by refusing.
 */

import { describe, expect, it } from 'vitest';

import { ContentValidationError, loadContent, validateContent } from '@mm/content';
import type { ContentDiagnostic } from '@mm/content';

import { brokenSource, recordById } from './fixtures.js';

function expectHardFail(source: Parameters<typeof loadContent>[0]): readonly ContentDiagnostic[] {
  let thrown: unknown;
  try {
    loadContent(source);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(ContentValidationError);
  expect(validateContent(source).registry).toBeUndefined();
  return (thrown as ContentValidationError).diagnostics;
}

/** The id of a shipped node that already carries a sustain block. */
function sustainedNodeId(): string {
  const source = validateContent(
    // A clean load, only to find the id: the shipped set is what these
    // mutations are applied to and the node that carries the block is a content
    // judgement that will move.
    brokenSource(() => undefined),
  );
  const registry = source.registry;
  if (registry === undefined) throw new Error('the shipped content set does not load');
  const found = registry.nodes.find((node) => node.record.sustain !== undefined);
  if (found === undefined) throw new Error('no shipped node declares a sustain condition');
  return found.record.id;
}

describe('a sustain condition may not reach into a raid', () => {
  it('rejects a sustained node carrying an engagement-scale effect', () => {
    // `vision.md` §13 records that the first thing to settle about a ritual is
    // whether it is raid-scale, world-scale, or both, because it decides which
    // clock it runs on. This check is how content is stopped from settling it.
    const diagnostics = expectHardFail(
      brokenSource((documents) => {
        const node = recordById(documents, 'node.json', sustainedNodeId());
        const effects = node['effects'] as Record<string, unknown>[];
        effects.push({ primitive: 'ward', magnitude: 256, target: 'self', durationTicks: 0 });
      }),
    );
    const sustainDiagnostics = diagnostics.filter((entry) => entry.code === 'sustain-invariant');
    expect(sustainDiagnostics).toHaveLength(1);
    expect(sustainDiagnostics[0]?.message).toContain('ward');
    expect(sustainDiagnostics[0]?.message).toContain('engagement');
  });
});

describe('a cell floor must be satisfiable and must describe a group', () => {
  it('rejects a floor larger than the roster it applies to', () => {
    const diagnostics = expectHardFail(
      brokenSource((documents) => {
        const node = recordById(documents, 'node.json', sustainedNodeId());
        node['sustain'] = { minHolders: 2, minHolderCells: 5, onLapse: 'suspend' };
      }),
    );
    const sustainDiagnostics = diagnostics.filter((entry) => entry.code === 'sustain-invariant');
    expect(sustainDiagnostics).toHaveLength(1);
    expect(sustainDiagnostics[0]?.message).toContain('unsatisfiable');
  });

  it('rejects a cell floor on a roster of one', () => {
    const diagnostics = expectHardFail(
      brokenSource((documents) => {
        const node = recordById(documents, 'node.json', sustainedNodeId());
        node['sustain'] = { minHolders: 1, minHolderCells: 2, onLapse: 'extinguish' };
      }),
    );
    const sustainDiagnostics = diagnostics.filter((entry) => entry.code === 'sustain-invariant');
    expect(sustainDiagnostics.length).toBeGreaterThanOrEqual(1);
    expect(sustainDiagnostics.map((entry) => entry.message).join('\n')).toContain('group');
  });
});

describe('the shipped set satisfies all three', () => {
  it('loads, and every sustained node is world-scale throughout', () => {
    const result = validateContent(brokenSource(() => undefined));
    const registry = result.registry;
    expect(registry).toBeDefined();
    if (registry === undefined) return;

    const scaleOf = new Map(
      registry.primitives.map((entry) => [entry.record.id, entry.record.scale]),
    );
    const sustained = registry.nodes.filter((node) => node.record.sustain !== undefined);
    expect(sustained.length).toBeGreaterThan(0);
    for (const node of sustained) {
      for (const effect of node.record.effects) {
        expect(scaleOf.get(effect.primitive)).toBe('world');
      }
      const sustain = node.record.sustain;
      if (sustain?.minHolderCells !== undefined) {
        expect(sustain.minHolderCells).toBeLessThanOrEqual(sustain.minHolders);
        expect(sustain.minHolders).toBeGreaterThan(1);
      }
    }
  });
});
