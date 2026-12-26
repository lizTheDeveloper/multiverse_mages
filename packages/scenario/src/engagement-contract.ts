/*
 * Multiverse Mages — the wire contract `mages.engagement/1`: types, validation, hashing.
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
 * The request and response of `POST /v1/engagements`, exactly as contract
 * `mages.engagement/1` draws them (restated in
 * `openspec/changes/engagement-resolver/specs/engagement-resolver/spec.md`). A change to that file is a new contract version, never an edit,
 * so nothing here is configurable.
 *
 * ## 400 and 422 are different questions
 *
 * This module answers the first: is the request **well-formed** — the right
 * shape, the right types, in range, nothing unknown. That needs no content.
 * `engagement.ts` answers the second: can the named translation **carry** it —
 * are its paradigms, kinds and species ones the translation knows. A request
 * can be perfectly formed and still name a paradigm nobody has translated, and
 * the caller needs to tell those apart: a 400 is the caller's bug, a 422 is a
 * gap in the translation.
 *
 * The one 400 that looks like a translation question is a force's `paradigm`
 * missing from its own side's `laws.paradigms`. It is not: the contract makes it
 * a property of the request alone, decidable without knowing what any paradigm
 * means.
 *
 * ## The first problem, in a fixed order
 *
 * Exactly one error comes back, and it is always the same one for the same
 * bytes: objects are checked unknown-fields-first (alphabetically), then their
 * declared fields in contract order, arrays in index order. An error that
 * depended on key iteration order would make two byte-identical requests
 * disagree about what is wrong with them.
 *
 * ## Integers only, checked against the source text
 *
 * `JSON.parse` turns `1.0` into `1`, so a float can arrive looking like an
 * integer. The reviver reads each number's own source text and marks any with a
 * `.`, `e` or `E` in it, so `"count": 3.0` is refused as a non-integer rather
 * than silently accepted — the contract's "no floats anywhere" is about the
 * wire, not about what a parser happens to normalise it to.
 */

import { createHash } from 'node:crypto';

/** The contract this module implements. */
export const ENGAGEMENT_CONTRACT = 'mages.engagement/1';

/** The largest request body the contract accepts, in bytes. Over it is a 413. */
export const ENGAGEMENT_BODY_LIMIT = 64 * 1024;

/** Inclusive bounds the contract states. */
export const ENGAGEMENT_LIMITS = Object.freeze({
  idLength: 128,
  universeLength: 128,
  /** The contract bounds no token's length; these are ours, and generous. */
  tokenLength: 64,
  paradigmsPerSide: 128,
  forcesPerSide: 64,
  countMin: 1,
  countMax: 10_000,
  strengthMin: 0,
  strengthMax: 1_000_000,
});

export interface EngagementForce {
  readonly kind: string;
  readonly species: string;
  readonly count: number;
  readonly strength: number;
  readonly paradigm?: string;
}

export interface EngagementSide {
  readonly universe: string;
  readonly laws: { readonly paradigms: readonly string[] };
  readonly forces: readonly EngagementForce[];
}

export interface EngagementRequest {
  readonly contract: string;
  readonly translation: string;
  readonly engagementId: string;
  readonly seed: string;
  readonly host: EngagementSide;
  readonly attacker: EngagementSide;
}

export type EngagementSideName = 'attacker' | 'host';

export interface EngagementCasualty {
  readonly index: number;
  readonly lost: number;
}

export interface EngagementUntranslated {
  readonly side: EngagementSideName;
  readonly index: number;
  readonly why: string;
}

export interface EngagementResponse {
  readonly contract: string;
  readonly engagementId: string;
  readonly translation: string;
  readonly resolver: { readonly version: string; readonly content: string };
  readonly inputHash: string;
  readonly victor: 'attacker' | 'host' | 'none';
  readonly reason: string;
  readonly ticks: number;
  readonly casualties: {
    readonly attacker: readonly EngagementCasualty[];
    readonly host: readonly EngagementCasualty[];
  };
  readonly objectives: { readonly taken: number; readonly total: number };
  readonly untranslated: readonly EngagementUntranslated[];
  readonly outcomeHash: string;
}

/** A refusal: `400` malformed, `422` untranslatable. `field` is a JSONPath. */
export interface EngagementRefusal {
  readonly status: 400 | 422;
  readonly error: string;
  readonly field: string;
}

export type ParsedEngagement =
  | { readonly ok: true; readonly request: EngagementRequest }
  | { readonly ok: false; readonly refusal: EngagementRefusal };

/**
 * Canonical JSON: keys sorted by UTF-16 code unit, no whitespace, integers only.
 *
 * The same function as the multiverse ledger's `canonical()`, narrowed:
 * that one admits any finite number, and this one refuses anything that is not
 * a safe integer, because the contract admits no other number and a float in a
 * hash preimage is a determinism bug waiting for a second runtime.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isSafeInteger(value)) {
        throw new RangeError(`canonicalJson: ${String(value)} is not a safe integer`);
      }
      return JSON.stringify(value);
    case 'object': {
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort();
      return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
    }
    default:
      throw new TypeError(`canonicalJson: cannot encode a ${typeof value}`);
  }
}

/** SHA-256 of a string's UTF-8 bytes, as 64 lowercase hex characters. */
export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * A `uint32` derived from the request seed for one named purpose.
 *
 * Every seed the resolver needs — the raid's own, and one per participant
 * world — is a separate hash of the same 32 bytes, so no two of them can be
 * related by anything simpler than SHA-256, and adding a purpose later moves
 * none of the existing ones.
 */
export function derivedSeed(seed: string, purpose: string): number {
  const digest = createHash('sha256').update(`${ENGAGEMENT_CONTRACT}\n${purpose}\n${seed}`, 'utf8').digest();
  return digest.readUInt32BE(0);
}

/** `inputHash`: the canonical request's SHA-256. */
export function engagementInputHash(request: EngagementRequest): string {
  return sha256Hex(canonicalJson(request));
}

/** Stamps `outcomeHash` onto a response that does not carry one yet. */
export function sealEngagementResponse(unsealed: Omit<EngagementResponse, 'outcomeHash'>): EngagementResponse {
  return { ...unsealed, outcomeHash: sha256Hex(canonicalJson(unsealed)) };
}

// ---------------------------------------------------------------------------
// Parsing and validation
// ---------------------------------------------------------------------------

/** What the reviver leaves where a non-integer literal stood. */
const NOT_AN_INTEGER = Object.freeze({ notAnInteger: true });

interface ReviverContext {
  readonly source?: string;
}

function reviver(_key: string, value: unknown, context?: ReviverContext): unknown {
  if (typeof value === 'number' && context?.source !== undefined && /[.eE]/u.test(context.source)) {
    return NOT_AN_INTEGER;
  }
  return value;
}

// No parameter property: `scenario`'s sources also run under Node's type
// stripping (the sweep worker fixture), which admits erasable syntax only.
class Refused extends Error {
  readonly refusal: EngagementRefusal;

  constructor(refusal: EngagementRefusal) {
    super(refusal.error);
    this.refusal = refusal;
  }
}

function malformed(field: string, error: string): never {
  throw new Refused({ status: 400, error, field });
}

/**
 * Parses and validates a request body for well-formedness.
 *
 * Takes text, not bytes: the transport decodes (and refuses bad UTF-8) and
 * enforces the size cap, because a 413 is decided before anything is parsed.
 */
export function parseEngagementRequest(text: string): ParsedEngagement {
  let json: unknown;
  try {
    json = JSON.parse(text, reviver);
  } catch (error) {
    return {
      ok: false,
      refusal: {
        status: 400,
        error: `body is not JSON: ${error instanceof Error ? error.message : String(error)}`,
        field: '$',
      },
    };
  }
  try {
    return { ok: true, request: readRequest(json) };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, refusal: error.refusal };
    throw error;
  }
}

const REQUEST_FIELDS = ['contract', 'translation', 'engagementId', 'seed', 'host', 'attacker'] as const;
const SIDE_FIELDS = ['universe', 'laws', 'forces'] as const;
const LAWS_FIELDS = ['paradigms'] as const;
const FORCE_FIELDS = ['kind', 'species', 'count', 'strength'] as const;
const FORCE_OPTIONAL = ['paradigm'] as const;

const ENGAGEMENT_ID = /^[A-Za-z0-9:_-]{1,128}$/u;
const SEED = /^[0-9a-f]{64}$/u;
const TRANSLATION_ID = /^[a-z][a-z0-9-]*\/[1-9][0-9]*$/u;
/** Caller vocabulary — paradigm, kind, species ids. Bounded, printable, no spaces. */
const TOKEN = /^[A-Za-z0-9:_*.-]+$/u;

function readRequest(json: unknown): EngagementRequest {
  const body = objectAt(json, '$', REQUEST_FIELDS, []);
  const contract = stringAt(body['contract'], '$.contract', 64);
  if (contract !== ENGAGEMENT_CONTRACT) {
    malformed('$.contract', `contract must be "${ENGAGEMENT_CONTRACT}"`);
  }
  const translation = stringAt(body['translation'], '$.translation', ENGAGEMENT_LIMITS.tokenLength);
  if (!TRANSLATION_ID.test(translation)) {
    malformed('$.translation', 'translation must be a translation id such as "mvee-to-mages/1"');
  }
  const engagementId = stringAt(body['engagementId'], '$.engagementId', ENGAGEMENT_LIMITS.idLength);
  if (!ENGAGEMENT_ID.test(engagementId)) {
    malformed('$.engagementId', 'engagementId must match [A-Za-z0-9:_-]{1,128}');
  }
  const seed = stringAt(body['seed'], '$.seed', 64);
  if (!SEED.test(seed)) malformed('$.seed', 'seed must be 64 lowercase hex characters');
  const host = readSide(body['host'], '$.host');
  const attacker = readSide(body['attacker'], '$.attacker');
  return { contract, translation, engagementId, seed, host, attacker };
}

function readSide(json: unknown, path: string): EngagementSide {
  const side = objectAt(json, path, SIDE_FIELDS, []);
  const universe = stringAt(side['universe'], `${path}.universe`, ENGAGEMENT_LIMITS.universeLength);

  const laws = objectAt(side['laws'], `${path}.laws`, LAWS_FIELDS, []);
  const paradigmList = arrayAt(laws['paradigms'], `${path}.laws.paradigms`, 0, ENGAGEMENT_LIMITS.paradigmsPerSide);
  const paradigms: string[] = [];
  const seen = new Set<string>();
  paradigmList.forEach((entry, index) => {
    const where = `${path}.laws.paradigms[${String(index)}]`;
    const paradigm = tokenAt(entry, where);
    if (seen.has(paradigm)) malformed(where, `paradigm "${paradigm}" is listed twice`);
    seen.add(paradigm);
    paradigms.push(paradigm);
  });

  const forceList = arrayAt(side['forces'], `${path}.forces`, 1, ENGAGEMENT_LIMITS.forcesPerSide);
  const forces = forceList.map((entry, index) => readForce(entry, `${path}.forces[${String(index)}]`, seen));
  return { universe, laws: { paradigms }, forces };
}

function readForce(json: unknown, path: string, laws: ReadonlySet<string>): EngagementForce {
  const force = objectAt(json, path, FORCE_FIELDS, FORCE_OPTIONAL);
  const kind = tokenAt(force['kind'], `${path}.kind`);
  const species = tokenAt(force['species'], `${path}.species`);
  const count = integerAt(force['count'], `${path}.count`, ENGAGEMENT_LIMITS.countMin, ENGAGEMENT_LIMITS.countMax);
  const strength = integerAt(
    force['strength'],
    `${path}.strength`,
    ENGAGEMENT_LIMITS.strengthMin,
    ENGAGEMENT_LIMITS.strengthMax,
  );
  if (!Object.hasOwn(force, 'paradigm')) return { kind, species, count, strength };
  const paradigm = tokenAt(force['paradigm'], `${path}.paradigm`);
  if (!laws.has(paradigm)) {
    malformed(`${path}.paradigm`, `paradigm "${paradigm}" is not one of this side's laws.paradigms`);
  }
  return { kind, species, count, strength, paradigm };
}

function objectAt(
  json: unknown,
  path: string,
  required: readonly string[],
  optional: readonly string[],
): Record<string, unknown> {
  if (json === null || typeof json !== 'object' || Array.isArray(json) || json === NOT_AN_INTEGER) {
    malformed(path, 'must be an object');
  }
  const record = json as Record<string, unknown>;
  const known = new Set([...required, ...optional]);
  const unknown = Object.keys(record)
    .filter((key) => !known.has(key))
    .sort();
  const first = unknown[0];
  if (first !== undefined) malformed(`${path}.${first}`, `unknown field "${first}"`);
  for (const key of required) {
    if (!Object.hasOwn(record, key)) malformed(`${path}.${key}`, `missing required field "${key}"`);
  }
  return record;
}

function arrayAt(json: unknown, path: string, minItems: number, maxItems: number): readonly unknown[] {
  if (!Array.isArray(json)) malformed(path, 'must be an array');
  const list = json as readonly unknown[];
  if (list.length < minItems) malformed(path, `must hold at least ${String(minItems)} entries`);
  if (list.length > maxItems) malformed(path, `must hold at most ${String(maxItems)} entries`);
  return list;
}

function stringAt(json: unknown, path: string, maxLength: number): string {
  if (typeof json !== 'string') malformed(path, 'must be a string');
  const text = json as string;
  if (text.length === 0) malformed(path, 'must not be empty');
  if (text.length > maxLength) malformed(path, `must be at most ${String(maxLength)} characters`);
  return text;
}

function tokenAt(json: unknown, path: string): string {
  const text = stringAt(json, path, ENGAGEMENT_LIMITS.tokenLength);
  if (!TOKEN.test(text)) malformed(path, 'must be an id: letters, digits and : _ * . - only');
  return text;
}

function integerAt(json: unknown, path: string, minimum: number, maximum: number): number {
  if (json === NOT_AN_INTEGER) malformed(path, 'must be an integer, written without a fraction or exponent');
  if (typeof json !== 'number' || !Number.isSafeInteger(json)) malformed(path, 'must be an integer');
  const value = json as number;
  if (value < minimum || value > maximum) {
    malformed(path, `must be from ${String(minimum)} to ${String(maximum)}`);
  }
  // `-0` is an integer and in range for a zero minimum; canonical JSON writes
  // it `0`, so normalise here and the request and its hash agree.
  return value === 0 ? 0 : value;
}
