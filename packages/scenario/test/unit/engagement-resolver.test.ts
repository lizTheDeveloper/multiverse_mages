/*
 * Multiverse Mages — the engagement resolver: translation, arbitration, outcome, determinism.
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
  canonicalJson,
  engagementEnvironment,
  engagementInputHash,
  handleEngagement,
  parseEngagementRequest,
  resolveEngagement,
  sha256Hex,
} from '@mm/scenario';
import type { EngagementForce, EngagementResponse } from '@mm/scenario';

const environment = engagementEnvironment();

const SEED = '5eed'.repeat(16);

interface SideSpec {
  readonly laws: readonly string[];
  readonly forces: readonly EngagementForce[];
}

function requestText(host: SideSpec, attacker: SideSpec, seed = SEED, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    contract: 'mages.engagement/1',
    translation: 'mvee-to-mages/1',
    engagementId: 'test:engagement',
    seed,
    host: { universe: 'mvee:host', laws: { paradigms: host.laws }, forces: host.forces },
    attacker: { universe: 'mvee:attacker', laws: { paradigms: attacker.laws }, forces: attacker.forces },
    ...extra,
  });
}

function resolved(host: SideSpec, attacker: SideSpec, seed = SEED) {
  const parsed = parseEngagementRequest(requestText(host, attacker, seed));
  if (!parsed.ok) throw new Error(`request did not parse: ${JSON.stringify(parsed.refusal)}`);
  const result = resolveEngagement(environment, parsed.request);
  if (result.status !== 200) throw new Error(`request was refused: ${JSON.stringify(result.refusal)}`);
  return result;
}

const soldiers = (count: number, strength: number, species = 'human'): EngagementForce => ({
  kind: 'soldier',
  species,
  count,
  strength,
});
const mages = (count: number, strength: number, paradigm: string, species = 'human'): EngagementForce => ({
  kind: 'mage',
  species,
  count,
  strength,
  paradigm,
});

/** The contract file's own example. */
const EXAMPLE_HOST: SideSpec = {
  laws: ['academic', 'divine'],
  forces: [{ kind: 'warship:frigate', species: 'human', count: 12, strength: 40 }],
};
const EXAMPLE_ATTACKER: SideSpec = { laws: ['blood'], forces: [mages(3, 25, 'blood')] };

describe('the response', () => {
  const { response } = resolved(EXAMPLE_HOST, EXAMPLE_ATTACKER);

  it('carries the contract, the echoed id, the named translation and the resolver', () => {
    expect(response.contract).toBe('mages.engagement/1');
    expect(response.engagementId).toBe('test:engagement');
    expect(response.translation).toBe(`mages.translation:mvee-to-mages/1@${environment.translationHash}`);
    expect(environment.translationHash).toBe(sha256Hex(canonicalJson(environment.translation)));
    expect(response.resolver.content).toBe(environment.content.registry.contentRevision);
    expect(response.resolver.version).toMatch(/^\d+\.\d+\.\d+$/u);
  });

  it('hashes the canonical request and seals the rest of the response', () => {
    const parsed = parseEngagementRequest(requestText(EXAMPLE_HOST, EXAMPLE_ATTACKER));
    if (!parsed.ok) throw new Error('example must parse');
    expect(response.inputHash).toBe(engagementInputHash(parsed.request));
    const { outcomeHash, ...rest } = response;
    expect(outcomeHash).toBe(sha256Hex(canonicalJson(rest)));
  });

  it('names a RAID_END_REASON and a victor the contract allows', () => {
    expect(['portalCollapsed', 'objectivesResolved', 'sideEliminated', 'raidersWithdrew']).toContain(response.reason);
    expect(['attacker', 'host', 'none']).toContain(response.victor);
    expect(response.ticks).toBeGreaterThan(0);
    expect(response.objectives.taken).toBeLessThanOrEqual(response.objectives.total);
  });

  it('reports one casualty row per force, in force order', () => {
    expect(response.casualties.attacker.map((row) => row.index)).toEqual([0]);
    expect(response.casualties.host.map((row) => row.index)).toEqual([0]);
  });

  it('is integers only all the way down', () => {
    expect(() => canonicalJson(response)).not.toThrow();
  });
});

describe('determinism', () => {
  it('gives byte-identical bytes for identical request bytes, call after call', () => {
    const text = requestText(EXAMPLE_HOST, EXAMPLE_ATTACKER);
    const first = handleEngagement(environment, text);
    expect(first.status).toBe(200);
    for (let repeat = 0; repeat < 3; repeat += 1) expect(handleEngagement(environment, text)).toEqual(first);
  });

  it('gives the same bytes from a freshly loaded environment', () => {
    const text = requestText({ laws: ['escalation'], forces: [soldiers(60, 12)] }, { laws: ['escalation'], forces: [mages(4, 30, 'escalation'), soldiers(40, 10, 'orc')] });
    expect(handleEngagement(engagementEnvironment(), text)).toEqual(handleEngagement(environment, text));
  });

  it('does not depend on the key order the request arrived in', () => {
    const json = JSON.parse(requestText(EXAMPLE_HOST, EXAMPLE_ATTACKER)) as Record<string, unknown>;
    const reversed = JSON.stringify(Object.fromEntries(Object.entries(json).reverse()));
    expect(handleEngagement(environment, reversed)).toEqual(
      handleEngagement(environment, requestText(EXAMPLE_HOST, EXAMPLE_ATTACKER)),
    );
  });

  it('lets the seed move the outcome (the seed is not ignored)', () => {
    const host: SideSpec = { laws: ['blood'], forces: [soldiers(50, 10), mages(2, 20, 'blood')] };
    const attacker: SideSpec = { laws: ['blood'], forces: [soldiers(50, 10, 'orc'), mages(2, 20, 'blood')] };
    const outcomes = new Set<string>();
    for (const digit of '0123456789abcdef') {
      const { response } = resolved(host, attacker, digit.repeat(64));
      outcomes.add(canonicalJson({ t: response.ticks, c: response.casualties, v: response.victor }));
    }
    expect(outcomes.size).toBeGreaterThan(1);
  });
});

describe('the host’s laws arbitrate', () => {
  // `blood`'s cells carry direct damage, so the same warband fights with it
  // when the host permits blood and with nothing when it does not.
  const attacker: SideSpec = { laws: ['blood'], forces: [mages(6, 40, 'blood')] };
  const defence = [soldiers(100, 10)];

  it('lets a permitted paradigm cast (positive control)', () => {
    const { diagnostics, response } = resolved({ laws: ['blood'], forces: defence }, attacker);
    expect(diagnostics.maskedByHost[0]).toBe(0);
    expect(diagnostics.magicHpRemoved[0]).toBeGreaterThan(0);
    expect(response.untranslated).toEqual([]);
  });

  it('masks a paradigm the host forbids: held, never cast', () => {
    const { diagnostics, response } = resolved({ laws: ['academic'], forces: defence }, attacker);
    expect(diagnostics.maskedByHost[0]).toBeGreaterThan(0);
    expect(diagnostics.magicHpRemoved[0]).toBe(0);
    expect(diagnostics.forbiddenCastsBlocked).toBe(0);
    expect(response.casualties.host[0]?.lost).toBe(0);
    expect(response.untranslated).toEqual([
      { side: 'attacker', index: 0, why: 'paradigm not in host laws: cast nothing' },
    ]);
  });

  it('decides what the warband can do to the defence', () => {
    // Who *wins* a permitted raid is the engine's objective rule and moves with
    // the seed; what the host's laws decide is whether the defence is touched.
    expect(resolved({ laws: ['blood'], forces: defence }, attacker).response.casualties.host[0]?.lost).toBeGreaterThan(0);
    const forbidden = resolved({ laws: ['academic'], forces: defence }, attacker).response;
    expect(forbidden.victor).toBe('host');
    expect(forbidden.casualties.host[0]?.lost).toBe(0);
  });
});

describe('outcomes', () => {
  it('lets a lopsided host win, and a lopsided attacker win', () => {
    const big = [soldiers(2_000, 50)];
    const small = [soldiers(20, 5, 'orc')];
    const hostWins = resolved({ laws: [], forces: big }, { laws: [], forces: small }).response;
    expect(hostWins.victor).toBe('host');
    expect(hostWins.casualties.attacker[0]?.lost).toBe(20);
    const attackerWins = resolved({ laws: [], forces: small }, { laws: [], forces: big }).response;
    expect(attackerWins.victor).toBe('attacker');
    expect(attackerWins.casualties.host[0]?.lost).toBe(20);
  });

  it('lets strength alone decide between equal numbers', () => {
    // Same count, same kind: only the translated hit points and damage differ.
    const weak = [soldiers(100, 1)];
    const strong = [soldiers(100, 100, 'orc')];
    const strongHost = resolved({ laws: [], forces: strong }, { laws: [], forces: weak }).response;
    expect(strongHost.victor).toBe('host');
    expect(strongHost.casualties.attacker[0]?.lost ?? 0).toBeGreaterThan(50);
    expect(strongHost.casualties.host[0]?.lost).toBe(0);
    const strongAttacker = resolved({ laws: [], forces: weak }, { laws: [], forces: strong }).response;
    expect(strongAttacker.casualties.host[0]?.lost ?? 0).toBeGreaterThan(50);
    expect(strongAttacker.casualties.attacker[0]?.lost).toBe(0);
  });

  it('keeps every casualty count within 0..count', () => {
    const host: SideSpec = {
      laws: ['blood', 'divine'],
      forces: [soldiers(9_999, 3), mages(40, 70, 'divine'), { kind: 'warship:carrier', species: 'elf', count: 7, strength: 1_000_000 }],
    };
    const attacker: SideSpec = {
      laws: ['blood', 'wild'],
      forces: [mages(10_000, 1_000_000, 'blood'), soldiers(1, 0), mages(1, 0, 'wild', 'celestial')],
    };
    for (const seed of ['1'.repeat(64), '2'.repeat(64), '3'.repeat(64)]) {
      const response: EngagementResponse = resolved(host, attacker, seed).response;
      response.casualties.host.forEach((row, index) => {
        expect(row.lost).toBeGreaterThanOrEqual(0);
        expect(row.lost).toBeLessThanOrEqual(host.forces[index]?.count ?? -1);
      });
      response.casualties.attacker.forEach((row, index) => {
        expect(row.lost).toBeGreaterThanOrEqual(0);
        expect(row.lost).toBeLessThanOrEqual(attacker.forces[index]?.count ?? -1);
      });
    }
  });

  it('says what did not survive translation', () => {
    const { response } = resolved(
      { laws: [], forces: [soldiers(10_000, 1_000_000)] },
      { laws: ['wild'], forces: [mages(40, 10, 'wild', 'celestial')] },
    );
    expect(response.untranslated).toEqual([
      { side: 'attacker', index: 0, why: 'fielded 32 of 40: side combatant cap' },
      { side: 'attacker', index: 0, why: 'paradigm not in host laws: cast nothing' },
      { side: 'attacker', index: 0, why: 'species "celestial" not in translation: fought as human' },
      { side: 'host', index: 0, why: 'strength saturated at the translation limit: hit points or damage capped' },
    ]);
  });

  it('fields a detachment force the combatant cap leaves no room for as lost nothing', () => {
    const forces = Array.from({ length: 40 }, () => soldiers(1, 10));
    const { response, diagnostics } = resolved({ laws: [], forces }, { laws: [], forces: [soldiers(10, 10)] });
    expect(diagnostics.fielded[1]).toBe(32);
    const notes = response.untranslated.filter((note) => note.side === 'host');
    expect(notes.map((note) => note.index)).toEqual([32, 33, 34, 35, 36, 37, 38, 39]);
    for (const index of [32, 33, 34, 35, 36, 37, 38, 39]) expect(response.casualties.host[index]?.lost).toBe(0);
  });
});

describe('422: what the translation cannot carry', () => {
  function refusal(text: string): { status: number; body: Record<string, unknown> } {
    const reply = handleEngagement(environment, text);
    return { status: reply.status, body: JSON.parse(reply.body) as Record<string, unknown> };
  }

  it('refuses an unknown translation', () => {
    expect(refusal(requestText(EXAMPLE_HOST, EXAMPLE_ATTACKER, SEED, { translation: 'mvee-to-mages/9' }))).toMatchObject({
      status: 422,
      body: { field: '$.translation' },
    });
  });

  it('refuses an untranslated paradigm in the laws', () => {
    expect(refusal(requestText({ ...EXAMPLE_HOST, laws: ['academic', 'necromancy'] }, EXAMPLE_ATTACKER))).toMatchObject({
      status: 422,
      body: { field: '$.host.laws.paradigms[1]' },
    });
  });

  it('refuses an untranslated kind, with an exact id or a pattern the translation lacks', () => {
    for (const kind of ['dragon', 'airship:zeppelin', 'warship']) {
      expect(
        refusal(requestText({ ...EXAMPLE_HOST, forces: [{ kind, species: 'human', count: 1, strength: 1 }] }, EXAMPLE_ATTACKER)),
      ).toMatchObject({ status: 422, body: { field: '$.host.forces[0].kind' } });
    }
  });

  it('refuses a magic kind with no paradigm, and a mundane kind carrying one', () => {
    expect(
      refusal(requestText({ ...EXAMPLE_HOST, forces: [{ kind: 'mage', species: 'human', count: 1, strength: 1 }] }, EXAMPLE_ATTACKER)),
    ).toMatchObject({ status: 422, body: { field: '$.host.forces[0].paradigm' } });
    expect(
      refusal(
        requestText(
          { ...EXAMPLE_HOST, forces: [{ kind: 'soldier', species: 'human', count: 1, strength: 1, paradigm: 'divine' }] },
          EXAMPLE_ATTACKER,
        ),
      ),
    ).toMatchObject({ status: 422, body: { field: '$.host.forces[0].paradigm' } });
  });

  it('fights an unknown species as the declared default rather than refusing it', () => {
    const reply = handleEngagement(
      environment,
      requestText({ ...EXAMPLE_HOST, forces: [{ kind: 'soldier', species: 'thrakeen', count: 5, strength: 5 }] }, EXAMPLE_ATTACKER),
    );
    expect(reply.status).toBe(200);
  });

  it('answers a malformed request 400 before asking the translation anything', () => {
    const text = requestText({ ...EXAMPLE_HOST, laws: ['necromancy'] }, EXAMPLE_ATTACKER, 'nope');
    expect(refusal(text)).toMatchObject({ status: 400, body: { field: '$.seed' } });
  });
});
