/*
 * Multiverse Mages — the translation content kind: schema, cross-references, lookup.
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

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  ContentValidationError,
  loadContent,
  loadTranslation,
  memorySource,
  shippedContentSource,
  shippedTranslationDirectory,
  translatedKindOf,
  validateTranslation,
} from '@mm/content';
import type { TranslationRecord } from '@mm/content';

const registry = loadContent(shippedContentSource());

/** The paradigm ids MVEE ships, as the engagement-resolver brief lists them. */
const MVEE_PARADIGMS = [
  'academic', 'pact', 'names', 'breath', 'divine', 'blood', 'emotional', 'tethermancy', 'debt',
  'bureaucratic', 'luck', 'threshold', 'belief', 'consumption', 'silence', 'paradox', 'echo', 'game',
  'craft', 'commerce', 'lunar', 'seasonal', 'age', 'spirit_accord', 'ferromancy', 'dream', 'song',
  'rune', 'animus', 'dimensional_powers', 'dimension', 'escalation', 'corruption_crown', 'talent',
  'narrative', 'pun', 'wild',
];

function shippedJson(): Record<string, unknown> {
  return JSON.parse(readFileSync(`${shippedTranslationDirectory()}/mvee-to-mages-1.json`, 'utf8')) as Record<
    string,
    unknown
  >;
}

function mutated(edit: (json: Record<string, unknown>) => void): unknown {
  const json = shippedJson();
  edit(json);
  return json;
}

describe('the shipped mvee-to-mages/1 translation', () => {
  const translation = loadTranslation('mvee-to-mages-1', registry);

  it('loads and validates against the shipped registry', () => {
    expect(translation.id).toBe('mvee-to-mages/1');
    expect(translation.foreignMagic).toBe('forbidden');
  });

  it('translates every MVEE paradigm, and nothing else', () => {
    expect(Object.keys(translation.paradigms).sort()).toEqual([...MVEE_PARADIGMS].sort());
  });

  it('names only cells the grid holds', () => {
    const cells = new Set(registry.cells.map((entry) => entry.record.id));
    for (const entry of Object.values(translation.paradigms)) {
      for (const cell of entry.cells) expect(cells.has(cell), cell).toBe(true);
    }
  });

  it('declares a default species that exists', () => {
    expect(translation.species.unknown).toEqual({ policy: 'as', species: 'human' });
  });

  it('resolves an exact kind before a prefix pattern, and a pattern for any suffix', () => {
    expect(translatedKindOf(translation, 'mage')?.source).toBe('mage');
    expect(translatedKindOf(translation, 'soldier')?.source).toBe('detachment');
    expect(translatedKindOf(translation, 'warship:frigate')).toBe(translation.kinds['warship:*']);
    expect(translatedKindOf(translation, 'warship:dreadnought')).toBe(translation.kinds['warship:*']);
    expect(translatedKindOf(translation, 'warship')).toBeUndefined();
    expect(translatedKindOf(translation, 'dragon')).toBeUndefined();
  });

  it('is frozen, so a resolver cannot edit the translation it is named by', () => {
    expect(Object.isFrozen(translation)).toBe(true);
    expect(Object.isFrozen(translation.paradigms['blood']?.cells)).toBe(true);
  });
});

describe('validateTranslation refuses what it should', () => {
  it('accepts the unedited document (positive control)', () => {
    expect(validateTranslation(shippedJson(), registry).diagnostics).toEqual([]);
  });

  it('refuses a paradigm naming a cell the grid does not hold', () => {
    const result = validateTranslation(
      mutated((json) => {
        (json['paradigms'] as Record<string, TranslationRecord['paradigms'][string]>)['blood'] = {
          cells: ['perdo-nowhere'],
          gloss: 'x',
        };
      }),
      registry,
    );
    expect(result.translation).toBeUndefined();
    expect(result.diagnostics.map((d) => [d.code, d.pointer])).toEqual([
      ['unknown-reference', '/paradigms/blood/cells/0'],
    ]);
  });

  it('refuses a species mapped to one the registry does not hold', () => {
    const result = validateTranslation(
      mutated((json) => {
        ((json['species'] as Record<string, unknown>)['map'] as Record<string, string>)['human'] = 'hobbit';
      }),
      registry,
    );
    expect(result.diagnostics.map((d) => d.pointer)).toEqual(['/species/map/human']);
  });

  it('refuses an unknown default species', () => {
    const result = validateTranslation(
      mutated((json) => {
        (json['species'] as Record<string, unknown>)['unknown'] = { policy: 'as', species: 'hobbit' };
      }),
      registry,
    );
    expect(result.diagnostics.map((d) => d.pointer)).toEqual(['/species/unknown/species']);
  });

  it('refuses an unknown field, a zero denominator and a malformed kind pattern', () => {
    expect(validateTranslation(mutated((json) => (json['extra'] = 1)), registry).diagnostics).not.toEqual([]);
    expect(
      validateTranslation(
        mutated((json) => {
          const kinds = json['kinds'] as Record<string, Record<string, unknown>>;
          (kinds['soldier'] as Record<string, unknown>)['damage'] = { numerator: 1, denominator: 0 };
        }),
        registry,
      ).diagnostics,
    ).not.toEqual([]);
    expect(
      validateTranslation(
        mutated((json) => {
          (json['kinds'] as Record<string, unknown>)['war*ship'] = { source: 'mage', strengthPerTier: 1, gloss: 'x' };
        }),
        registry,
      ).diagnostics,
    ).not.toEqual([]);
  });

  it('throws from loadTranslation, naming every problem', () => {
    const bad = JSON.stringify(
      mutated((json) => {
        (json['paradigms'] as Record<string, unknown>)['blood'] = { cells: ['perdo-nowhere'], gloss: 'x' };
        ((json['species'] as Record<string, unknown>)['map'] as Record<string, string>)['human'] = 'hobbit';
      }),
    );
    expect(() => loadTranslation('mvee-to-mages-1', registry, memorySource({ 'mvee-to-mages-1.json': bad }))).toThrow(
      ContentValidationError,
    );
    try {
      loadTranslation('mvee-to-mages-1', registry, memorySource({ 'mvee-to-mages-1.json': bad }));
    } catch (error) {
      expect((error as ContentValidationError).diagnostics).toHaveLength(2);
    }
  });

  it('throws when the id does not match the file it was loaded from', () => {
    const renamed = JSON.stringify(mutated((json) => (json['id'] = 'mvee-to-mages/2')));
    expect(() =>
      loadTranslation('mvee-to-mages-1', registry, memorySource({ 'mvee-to-mages-1.json': renamed })),
    ).toThrow(/does not match its file name/u);
  });
});
