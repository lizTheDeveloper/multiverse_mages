/*
 * Multiverse Mages — mages.engagement/1 request validation, canonical JSON and hashes.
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

import { describe, expect, it } from 'vitest';

import {
  ENGAGEMENT_CONTRACT,
  canonicalJson,
  derivedSeed,
  engagementInputHash,
  parseEngagementRequest,
  sealEngagementResponse,
  sha256Hex,
} from '@mm/scenario';

/** The contract file's own example request. */
function example(): Record<string, unknown> {
  return {
    contract: 'mages.engagement/1',
    translation: 'mvee-to-mages/1',
    engagementId: 'mvee:inv-7f3a',
    seed: '0123456789abcdef'.repeat(4),
    host: {
      universe: 'mvee:u-host',
      laws: { paradigms: ['academic', 'divine'] },
      forces: [{ kind: 'warship:frigate', species: 'human', count: 12, strength: 40 }],
    },
    attacker: {
      universe: 'mvee:u-attacker',
      laws: { paradigms: ['blood'] },
      forces: [{ kind: 'mage', species: 'human', count: 3, strength: 25, paradigm: 'blood' }],
    },
  };
}

type Json = Record<string, unknown>;

function refusalOf(text: string): { status: number; field: string; error: string } {
  const parsed = parseEngagementRequest(text);
  if (parsed.ok) throw new Error(`expected a refusal for ${text}`);
  return parsed.refusal;
}

function withEdit(edit: (json: Json) => void): string {
  const json = example();
  edit(json);
  return JSON.stringify(json);
}

const side = (json: Json, name: 'host' | 'attacker'): Json => json[name] as Json;
const force = (json: Json, name: 'host' | 'attacker', index = 0): Json =>
  (side(json, name)['forces'] as Json[])[index] as Json;

describe('parseEngagementRequest', () => {
  it('accepts the contract example (positive control)', () => {
    const parsed = parseEngagementRequest(JSON.stringify(example()));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.request.attacker.forces[0]?.paradigm).toBe('blood');
      expect(parsed.request.host.forces[0]?.paradigm).toBeUndefined();
    }
  });

  it.each([
    ['not JSON', '{', '$'],
    ['an array body', '[]', '$'],
    ['a null body', 'null', '$'],
  ])('refuses %s with 400 at $', (_name, text, field) => {
    const refusal = refusalOf(text);
    expect(refusal.status).toBe(400);
    expect(refusal.field).toBe(field);
  });

  it.each<[string, (json: Json) => void, string]>([
    ['an unknown top-level field', (j) => (j['extra'] = 1), '$.extra'],
    ['the alphabetically first of two unknown fields', (j) => ((j['zz'] = 1), (j['aa'] = 1)), '$.aa'],
    ['a missing seed', (j) => delete j['seed'], '$.seed'],
    ['another contract version', (j) => (j['contract'] = 'mages.engagement/2'), '$.contract'],
    ['a malformed translation id', (j) => (j['translation'] = 'mvee to mages'), '$.translation'],
    ['an engagementId with a space', (j) => (j['engagementId'] = 'inv 1'), '$.engagementId'],
    ['an engagementId of 129 characters', (j) => (j['engagementId'] = 'a'.repeat(129)), '$.engagementId'],
    ['an uppercase seed', (j) => (j['seed'] = 'AB'.repeat(32)), '$.seed'],
    ['a 63-character seed', (j) => (j['seed'] = 'a'.repeat(63)), '$.seed'],
    ['a universe of 129 characters', (j) => (side(j, 'host')['universe'] = 'u'.repeat(129)), '$.host.universe'],
    ['an empty universe', (j) => (side(j, 'attacker')['universe'] = ''), '$.attacker.universe'],
    ['an unknown field in laws', (j) => ((side(j, 'host')['laws'] as Json)['edicts'] = []), '$.host.laws.edicts'],
    [
      'a duplicated paradigm',
      (j) => ((side(j, 'host')['laws'] as Json)['paradigms'] = ['divine', 'divine']),
      '$.host.laws.paradigms[1]',
    ],
    ['no forces', (j) => (side(j, 'host')['forces'] = []), '$.host.forces'],
    [
      '65 forces',
      (j) => (side(j, 'host')['forces'] = Array.from({ length: 65 }, () => force(example(), 'host'))),
      '$.host.forces',
    ],
    ['a zero count', (j) => (force(j, 'host')['count'] = 0), '$.host.forces[0].count'],
    ['a count over 10,000', (j) => (force(j, 'host')['count'] = 10_001), '$.host.forces[0].count'],
    ['a negative strength', (j) => (force(j, 'host')['strength'] = -1), '$.host.forces[0].strength'],
    ['a strength over 1,000,000', (j) => (force(j, 'host')['strength'] = 1_000_001), '$.host.forces[0].strength'],
    ['a count given as a string', (j) => (force(j, 'host')['count'] = '12'), '$.host.forces[0].count'],
    ['an unknown force field', (j) => (force(j, 'attacker')['morale'] = 3), '$.attacker.forces[0].morale'],
    [
      'a paradigm outside its own side’s laws',
      (j) => (force(j, 'attacker')['paradigm'] = 'divine'),
      '$.attacker.forces[0].paradigm',
    ],
    ['a kind with a space', (j) => (force(j, 'host')['kind'] = 'war ship'), '$.host.forces[0].kind'],
  ])('refuses %s with 400 at its path', (_name, edit, field) => {
    const refusal = refusalOf(withEdit(edit));
    expect(refusal.status).toBe(400);
    expect(refusal.field).toBe(field);
  });

  it('refuses a float written as 12.0 even though it parses to an integer', () => {
    const text = JSON.stringify(example()).replace('"count":12', '"count":12.0');
    expect(text).toContain('12.0');
    const refusal = refusalOf(text);
    expect(refusal).toMatchObject({ status: 400, field: '$.host.forces[0].count' });
    expect(refusal.error).toMatch(/fraction or exponent/u);
  });

  it('refuses an exponent literal, and a fraction anywhere a number appears', () => {
    expect(refusalOf(JSON.stringify(example()).replace('"strength":40', '"strength":4e1')).field).toBe(
      '$.host.forces[0].strength',
    );
    expect(refusalOf(JSON.stringify(example()).replace('"strength":25', '"strength":25.5')).field).toBe(
      '$.attacker.forces[0].strength',
    );
  });

  it('checks host before attacker, and the first force before the second', () => {
    const text = withEdit((j) => {
      force(j, 'attacker')['count'] = 0;
      force(j, 'host')['strength'] = -5;
    });
    expect(refusalOf(text).field).toBe('$.host.forces[0].strength');
  });

  it('gives the same refusal for the same bytes', () => {
    const text = withEdit((j) => ((j['b'] = 1), (j['a'] = 2)));
    expect(refusalOf(text)).toEqual(refusalOf(text));
  });
});

describe('canonical JSON and the hashes', () => {
  it('sorts keys, drops whitespace and keeps integers', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 'x', c: null }], e: true })).toBe(
      '{"a":[2,{"c":null,"d":"x"}],"b":1,"e":true}',
    );
  });

  it('refuses a float rather than printing one', () => {
    expect(() => canonicalJson({ a: 0.5 })).toThrow(RangeError);
    expect(() => canonicalJson({ a: 2 ** 60 })).toThrow(RangeError);
  });

  it('is sha256 over the UTF-8 bytes', () => {
    // The empty string's SHA-256, as every implementation agrees.
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('hashes a request independent of the key order it arrived in', () => {
    const a = parseEngagementRequest(JSON.stringify(example()));
    const reordered = example();
    const shuffled = Object.fromEntries(Object.entries(reordered).reverse());
    const b = parseEngagementRequest(JSON.stringify(shuffled));
    if (!a.ok || !b.ok) throw new Error('example must parse');
    expect(engagementInputHash(a.request)).toBe(engagementInputHash(b.request));
    expect(engagementInputHash(a.request)).toMatch(/^[0-9a-f]{64}$/u);
  });

  it('seals a response over everything but its own hash', () => {
    const sealed = sealEngagementResponse({
      contract: ENGAGEMENT_CONTRACT,
      engagementId: 'x',
      translation: 't',
      resolver: { version: 'v', content: 'c' },
      inputHash: 'i',
      victor: 'none',
      reason: 'portalCollapsed',
      ticks: 3,
      casualties: { attacker: [], host: [] },
      objectives: { taken: 0, total: 0 },
      untranslated: [],
    });
    const { outcomeHash, ...rest } = sealed;
    expect(outcomeHash).toBe(sha256Hex(canonicalJson(rest)));
  });

  it('derives unrelated uint32 seeds for different purposes from one request seed', () => {
    const seed = 'ab'.repeat(32);
    const raid = derivedSeed(seed, 'raid');
    expect(raid).toBe(derivedSeed(seed, 'raid'));
    expect(raid).not.toBe(derivedSeed(seed, 'host-world'));
    expect(raid).not.toBe(derivedSeed('ac'.repeat(32), 'raid'));
    expect(Number.isInteger(raid) && raid >= 0 && raid <= 0xffff_ffff).toBe(true);
  });
});
