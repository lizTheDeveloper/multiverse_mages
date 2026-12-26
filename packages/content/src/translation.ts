/*
 * Multiverse Mages — translations from another game's vocabulary into this one's.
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
 * A translation is the data half of the engagement resolver (contract
 * `mages.engagement/1`): which grid cells another game's paradigm means, which
 * species its peoples are, and how its combatant kinds become raid combatants.
 *
 * **Outside `contentRevision`, like the audio set.** A translation is read by
 * the resolver and never by a universe's own simulation, so folding it into the
 * hash two universes compare would make adding one move every golden fixture
 * for no change in behaviour. It is named in a resolver response by its own
 * hash instead.
 *
 * Validated in two passes, like the main registry: the schema, then the
 * cross-references the schema cannot see — every cell and species it names
 * must exist in the registry it will be used with. A translation that names a
 * cell the grid lacks would otherwise grant nothing, and the battle would be
 * fought by mages holding no magic without anything saying so.
 */

import { fileURLToPath } from 'node:url';

import { ContentValidationError, sortDiagnostics } from './diagnostics.js';
import type { ContentDiagnostic } from './diagnostics.js';
import { CompiledSchema } from './json-schema.js';
import { directorySource } from './source.js';
import type { ContentSource } from './source.js';
import type { ContentRegistry } from './types.js';

/** What an attacker's paradigm absent from the host's laws does. */
export type ForeignMagicPolicy = 'forbidden' | 'refuse';

/** An integer ratio. `denominator` is at least 1. */
export interface TranslationRatio {
  readonly numerator: number;
  readonly denominator: number;
}

export interface TranslatedParadigm {
  /** Cell ids, as `cell.json` spells them. */
  readonly cells: readonly string[];
  readonly gloss: string;
}

export interface MageKind {
  readonly source: 'mage';
  /** A mage holds her paradigm's nodes up to tier `1 + strength / strengthPerTier`. */
  readonly strengthPerTier: number;
  readonly gloss: string;
}

export interface DetachmentKind {
  readonly source: 'detachment';
  /** How many of the caller's units one detachment stands for, at most. */
  readonly unitsPerDetachment: number;
  /** Hit points, `fp`, per unit of (units × strength). */
  readonly health: TranslationRatio;
  /** Intrinsic damage per tick, `fp`, per unit of (units × strength). */
  readonly damage: TranslationRatio;
  readonly gloss: string;
}

export type TranslatedKind = MageKind | DetachmentKind;

export type UnknownSpeciesPolicy =
  | { readonly policy: 'refuse' }
  | { readonly policy: 'as'; readonly species: string };

export interface TranslationRecord {
  /** `<from>-to-<to>/<version>`, e.g. `mvee-to-mages/1`. */
  readonly id: string;
  readonly from: string;
  readonly to: 'mages';
  readonly gloss: string;
  readonly foreignMagic: ForeignMagicPolicy;
  readonly paradigms: Readonly<Record<string, TranslatedParadigm>>;
  readonly species: {
    readonly map: Readonly<Record<string, string>>;
    readonly unknown: UnknownSpeciesPolicy;
  };
  /** Exact ids, or `prefix:*` patterns. */
  readonly kinds: Readonly<Record<string, TranslatedKind>>;
  readonly limits: {
    /** Cap on one detachment's hit points, `fp`. Keeps the engine's `i32` rows in range. */
    readonly maxDetachmentHealth: number;
    /** Cap on one detachment's per-tick damage, `fp`. */
    readonly maxDetachmentDamage: number;
    /** Deepest tier a translated mage may hold. */
    readonly maxTier: number;
  };
  readonly tuningStatus: 'untuned' | 'provisional' | 'tuned';
}

/** Shipped translations, by file stem. The file stem is the id with `/` as `-`. */
export const TRANSLATION_FILES = ['mvee-to-mages-1'] as const;

export type TranslationFile = (typeof TRANSLATION_FILES)[number];

const SCHEMA_FILE = 'translation.schema.json';

/** Absolute path of this package's shipped `data/translation` directory. */
export function shippedTranslationDirectory(): string {
  return fileURLToPath(new URL('../data/translation', import.meta.url));
}

/** Absolute path of this package's shipped `schema/translation` directory. */
export function shippedTranslationSchemaDirectory(): string {
  return fileURLToPath(new URL('../schema/translation', import.meta.url));
}

let cachedSchema: CompiledSchema | undefined;

export function translationSchema(): CompiledSchema {
  if (cachedSchema !== undefined) return cachedSchema;
  const source = directorySource(shippedTranslationSchemaDirectory(), 'schema/translation');
  const text = source.read(SCHEMA_FILE);
  if (text === undefined) throw new Error(`${SCHEMA_FILE} is missing from ${source.origin}`);
  cachedSchema = new CompiledSchema(JSON.parse(text), `schema/translation/${SCHEMA_FILE}`);
  return cachedSchema;
}

export interface TranslationValidationResult {
  readonly diagnostics: readonly ContentDiagnostic[];
  readonly translation?: TranslationRecord;
}

/**
 * Validates one translation document against the schema and against `registry`.
 *
 * Every problem is reported, not the first, for the reason the main loader
 * gives: an author fixing one typo per run is an author who stops running it.
 */
export function validateTranslation(
  json: unknown,
  registry: ContentRegistry,
  file = 'translation.json',
): TranslationValidationResult {
  const diagnostics: ContentDiagnostic[] = [...translationSchema().validate(json, file)];
  if (diagnostics.length > 0) return { diagnostics: sortDiagnostics(diagnostics) };

  const record = json as TranslationRecord;
  const cells = new Set(registry.cells.map((entry) => entry.record.id));
  const species = new Set(registry.species.map((entry) => entry.record.id));

  for (const [paradigm, entry] of Object.entries(record.paradigms)) {
    entry.cells.forEach((cell, index) => {
      if (!cells.has(cell)) {
        diagnostics.push({
          file,
          pointer: `/paradigms/${paradigm}/cells/${String(index)}`,
          code: 'unknown-reference',
          message: `paradigm "${paradigm}" names cell "${cell}", which the registry does not hold`,
        });
      }
    });
  }
  for (const [from, to] of Object.entries(record.species.map)) {
    if (!species.has(to)) {
      diagnostics.push({
        file,
        pointer: `/species/map/${from}`,
        code: 'unknown-reference',
        message: `species "${from}" maps to "${to}", which the registry does not hold`,
      });
    }
  }
  if (record.species.unknown.policy === 'as' && !species.has(record.species.unknown.species)) {
    diagnostics.push({
      file,
      pointer: '/species/unknown/species',
      code: 'unknown-reference',
      message: `the default species "${record.species.unknown.species}" is not in the registry`,
    });
  }
  if (record.limits.maxTier > maxTierOf(registry)) {
    diagnostics.push({
      file,
      pointer: '/limits/maxTier',
      code: 'content-invariant',
      message: `maxTier ${String(record.limits.maxTier)} is deeper than any node in the registry`,
    });
  }

  if (diagnostics.length > 0) return { diagnostics: sortDiagnostics(diagnostics) };
  return { diagnostics: [], translation: deepFreeze(record) };
}

/**
 * Loads and validates a shipped translation, throwing on any problem.
 *
 * @param source - where to read `<file>.json` from; the shipped directory by default.
 */
export function loadTranslation(
  file: TranslationFile,
  registry: ContentRegistry,
  source: ContentSource = directorySource(shippedTranslationDirectory(), 'data/translation'),
): TranslationRecord {
  const name = `${file}.json`;
  const text = source.read(name);
  if (text === undefined) {
    throw new ContentValidationError([
      { file: name, pointer: '', code: 'file-missing', message: `translation is missing from ${source.origin}` },
    ]);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new ContentValidationError([
      {
        file: name,
        pointer: '',
        code: 'file-unparsable',
        message: `not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      },
    ]);
  }
  const result = validateTranslation(json, registry, name);
  if (result.translation === undefined) throw new ContentValidationError(result.diagnostics);
  if (result.translation.id.replace('/', '-') !== file) {
    throw new ContentValidationError([
      {
        file: name,
        pointer: '/id',
        code: 'content-invariant',
        message: `id "${result.translation.id}" does not match its file name "${file}"`,
      },
    ]);
  }
  return result.translation;
}

/**
 * The kind entry a caller's combatant kind resolves to, or `undefined`.
 *
 * An exact id first, then the `prefix:*` pattern for its first segment. One
 * lookup each, so resolution cannot depend on the order the keys were authored.
 */
export function translatedKindOf(translation: TranslationRecord, kind: string): TranslatedKind | undefined {
  if (Object.hasOwn(translation.kinds, kind)) return translation.kinds[kind];
  const colon = kind.indexOf(':');
  if (colon <= 0) return undefined;
  const pattern = `${kind.slice(0, colon)}:*`;
  return Object.hasOwn(translation.kinds, pattern) ? translation.kinds[pattern] : undefined;
}

function maxTierOf(registry: ContentRegistry): number {
  let deepest = 0;
  for (const entry of registry.nodes) if (entry.record.tier > deepest) deepest = entry.record.tier;
  return deepest;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const nested of Object.values(value as Record<string, unknown>)) deepFreeze(nested);
    Object.freeze(value);
  }
  return value;
}
