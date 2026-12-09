/*
 * Multiverse Mages — adversarial tests for the engagement resolver (breaker round 7).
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

import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';

import { createResolverServer } from '@mm/resolver';
import { canonicalJson, engagementEnvironment, handleEngagement, parseEngagementRequest } from '@mm/scenario';

const environment = engagementEnvironment();
const SEED = 'ab'.repeat(32);

type Force = Record<string, unknown>;
const body = (host: Force[], attacker: Force[], hostLaws: string[] = ['blood'], attackerLaws: string[] = ['blood'], over: Record<string, unknown> = {}): string =>
  JSON.stringify({
    contract: 'mages.engagement/1', translation: 'mvee-to-mages/1', engagementId: 'b7:x', seed: SEED,
    host: { universe: 'h', laws: { paradigms: hostLaws }, forces: host },
    attacker: { universe: 'a', laws: { paradigms: attackerLaws }, forces: attacker }, ...over,
  });
const sold = (count: number, strength: number): Force => ({ kind: 'soldier', species: 'human', count, strength });
const mage = (count: number, strength: number, paradigm = 'blood'): Force => ({ kind: 'mage', species: 'human', count, strength, paradigm });

describe('breaker7: engagement resolver', () => {
  it('HOLDS: casualties count every unit of a fully destroyed soldier host (lost is far below count when the host was wiped out)', () => {
    // HOLDS (probed as a suspected undercount; it counts units)
    const r = handleEngagement(environment, body([sold(100, 1)], [{ kind: 'warship:x', species: 'human', count: 50, strength: 1_000_000 }]));
    expect(r.status).toBe(200);
    const res = JSON.parse(r.body);
    expect(res.victor).toBe('attacker');
    // Every fielded soldier died: the host had nobody standing. Lost must equal count (100).
    expect(res.casualties.host[0].lost).toBe(100);
  });

  it('HOLDS: a request at the contract maximum (64 mage forces x 10000 on both sides) is resolved in bounded time', () => {
    // HOLDS (probed: combatant cap per force; measured below)
    const clean = Array.from({ length: 64 }, () => ({ kind: 'mage', species: 'human', count: 10_000, strength: 1_000_000, paradigm: 'blood' }));
    const t0 = Date.now();
    const r = handleEngagement(environment, body(clean, clean));
    const ms = Date.now() - t0;
    console.log(`max request: status ${r.status} in ${ms} ms`);
    expect(r.status).toBe(200);
    expect(ms).toBeLessThan(10_000);
  }, 120_000);

  it('HOLDS: float-looking and out-of-range integers are 400 with a JSONPath', () => {
    const cases: Array<[string, string]> = [
      ['"count": 3.0', '$.host.forces[0].count'], ['"count": 3e0', '$.host.forces[0].count'], ['"count": 1E1', '$.host.forces[0].count'],
      ['"count": 0', '$.host.forces[0].count'], ['"count": 10001', '$.host.forces[0].count'], ['"count": -1', '$.host.forces[0].count'],
      ['"count": 9007199254740993', '$.host.forces[0].count'], ['"count": "3"', '$.host.forces[0].count'], ['"count": null', '$.host.forces[0].count'],
    ];
    for (const [frag, path] of cases) {
      const text = body([sold(1, 1)], [mage(1, 1)]).replace('"count":1', frag);
      const r = handleEngagement(environment, text);
      expect(r.status, frag).toBe(400);
      expect(JSON.parse(r.body).field, frag).toBe(path);
    }
    for (const frag of ['"strength": 1000001', '"strength": 1e6', '"strength": 5.5', '"strength": -1']) {
      const r = handleEngagement(environment, body([sold(1, 1)], [mage(1, 1)]).replace('"strength":1', frag));
      expect(r.status, frag).toBe(400);
    }
    // -0 strength is the integer 0, and hashes like 0
    const z = handleEngagement(environment, body([sold(1, 1)], [mage(1, 1)]).replace('"strength":1', '"strength": -0'));
    expect(z.status).toBe(200);
  });

  it('HOLDS: unknown fields, duplicate keys, __proto__ and extra nesting are 400, deterministic and alphabetical', () => {
    for (const extra of [{ zeta: 1 }, { alpha: 1, zeta: 2 }]) {
      const r = handleEngagement(environment, body([sold(1, 1)], [mage(1, 1)], ['blood'], ['blood'], extra));
      expect(r.status).toBe(400);
      expect(JSON.parse(r.body).field).toBe('$.alpha' in {} ? '' : `$.${Object.keys(extra).sort()[0]}`);
    }
    const proto = body([sold(1, 1)], [mage(1, 1)]).replace('"seed"', '"__proto__":{"x":1},"seed"');
    expect(handleEngagement(environment, proto).status).toBe(400);
    const nested = body([sold(1, 1)], [mage(1, 1)]).replace('"universe":"h"', '"universe":"h","extra":{}');
    expect(JSON.parse(handleEngagement(environment, nested).body).field).toBe('$.host.extra');
    for (const text of ['', 'null', '[]', '1', '{', '"x"', '\u0000']) expect(handleEngagement(environment, text).status).toBe(400);
    expect(handleEngagement(environment, '['.repeat(60_000)).status).toBe(400);
  });

  it('HOLDS: 422 only for untranslatable content; paradigm outside own laws is 400', () => {
    expect(handleEngagement(environment, body([sold(1, 1)], [mage(1, 1, 'nope')], ['blood'], ['nope'])).status).toBe(422);
    expect(handleEngagement(environment, body([{ kind: 'dragonrider', species: 'human', count: 1, strength: 1 }], [mage(1, 1)])).status).toBe(422);
    expect(handleEngagement(environment, body([sold(1, 1)], [mage(1, 1)], ['blood'], ['blood'], { translation: 'other/1' })).status).toBe(422);
    expect(handleEngagement(environment, body([sold(1, 1)], [mage(1, 1, 'divine')])).status).toBe(400);
    expect(handleEngagement(environment, body([sold(1, 1)], [{ ...sold(1, 1), paradigm: 'blood' }])).status).toBe(422);
    expect(handleEngagement(environment, body([sold(1, 1)], [{ kind: 'mage', species: 'human', count: 1, strength: 1 }])).status).toBe(422);
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect([400, 422]).toContain(handleEngagement(environment, body([sold(1, 1)], [mage(1, 1, name)], ['blood'], [name])).status);
    }
  });

  it('HOLDS: foreign magic casts nothing, host laws arbitrate', () => {
    const r = handleEngagement(environment, body([sold(5, 5)], [mage(3, 50, 'divine')], ['blood'], ['divine']));
    expect(r.status).toBe(200);
    expect(JSON.parse(r.body).untranslated.some((u: { why: string }) => /cast nothing/.test(u.why))).toBe(true);
  });

  it('HOLDS: fuzz of valid requests never 5xx, is byte-deterministic, and casualties never exceed count', () => {
    let s = 12345;
    const rnd = (n: number): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n; };
    const paradigms = ['blood', 'divine', 'academic', 'breath', 'luck', 'wild', 'song', 'dream'];
    const species = ['human', 'elf', 'dwarf', 'alfar', 'zork', 'dragon'];
    const mkSide = (laws: string[]): Force[] => Array.from({ length: 1 + rnd(4) }, () => {
      const k = rnd(3);
      const base = { species: species[rnd(species.length)], count: [1, 2, 7, 25, 26, 400, 10_000][rnd(7)], strength: [0, 1, 10, 55, 1_000_000][rnd(5)] };
      if (k === 0) return { kind: 'mage', ...base, paradigm: laws[rnd(laws.length)] };
      return { kind: k === 1 ? 'soldier' : 'warship:frigate', ...base };
    });
    for (let i = 0; i < 40; i++) {
      const hl = paradigms.filter(() => rnd(2) === 0); if (hl.length === 0) hl.push('blood');
      const al = paradigms.filter(() => rnd(2) === 0); if (al.length === 0) al.push('divine');
      const text = body(mkSide(hl), mkSide(al), hl, al, { seed: Array.from({ length: 64 }, () => '0123456789abcdef'[rnd(16)]).join('') });
      const parsed = parseEngagementRequest(text);
      if (!parsed.ok) continue;
      let r1;
      try { r1 = handleEngagement(environment, text); } catch (e) { throw new Error(`5xx for ${text}: ${String(e)}`); }
      expect([200, 400, 422]).toContain(r1.status);
      expect(handleEngagement(environment, text).body).toBe(r1.body);
      if (r1.status === 200) {
        const res = JSON.parse(r1.body);
        for (const side of ['attacker', 'host'] as const) {
          const forces = parsed.request[side].forces;
          expect(res.casualties[side].length).toBe(forces.length);
          res.casualties[side].forEach((c: { index: number; lost: number }, idx: number) => {
            expect(c.index).toBe(idx);
            expect(c.lost).toBeGreaterThanOrEqual(0);
            expect(c.lost).toBeLessThanOrEqual(forces[idx]!.count);
          });
        }
        expect(res.objectives.taken).toBeLessThanOrEqual(res.objectives.total);
        expect(() => canonicalJson(res)).not.toThrow();
      }
    }
  }, 300_000);

  it('HTTP: 413 over 64 KiB (also chunked), exactly 64 KiB is read, bad UTF-8 is 400, never 5xx for junk', async () => {
    const server = createResolverServer({ environment, onFault: () => {} });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const post = async (b: string | Uint8Array | ReadableStream, headers: Record<string, string> = {}) => {
        const res = await fetch(`${base}/v1/engagements`, { method: 'POST', body: b, headers, ...(typeof b !== 'string' && !(b instanceof Uint8Array) ? { duplex: 'half' } : {}) } as RequestInit);
        return res.status;
      };
      const pad = (n: number) => body([sold(1, 1)], [mage(1, 1)]) + ' '.repeat(n);
      const base0 = Buffer.byteLength(pad(0));
      expect(await post(pad(65_536 - base0))).not.toBe(413);
      expect(await post(pad(65_537 - base0))).toBe(413);
      const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(pad(65_537 - base0))); c.close(); } });
      expect(await post(stream)).toBe(413);
      expect(await post(new Uint8Array([0xff, 0xfe, 0x7b]))).toBe(400);
      for (const junk of ['', '{}', 'null', '{"a":']) expect(await post(junk)).toBe(400);
      // multi-byte characters count as bytes, not characters
      const wide = body([sold(1, 1)], [mage(1, 1)], ['blood'], ['blood'], { engagementId: 'b7:x' }).replace('"h"', `"${'é'.repeat(100)}"`);
      expect([200, 400, 422]).toContain(await post(wide));
    } finally { server.close(); }
  }, 60_000);

  it('FIXED: a UTF-8 BOM before the JSON is silently stripped, so bytes that are not valid JSON get a 200', async () => {
    // FIXED (was BUG) packages/resolver/src/index.ts:107: TextDecoder defaults to ignoreBOM:false, which drops a leading BOM before JSON.parse sees it
    const server = createResolverServer({ environment, onFault: () => {} });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const bytes = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(body([sold(1, 1)], [mage(1, 1)]))]);
      const res = await fetch(`${base}/v1/engagements`, { method: 'POST', body: bytes });
      expect(res.status).toBe(400);
    } finally { server.close(); }
  });
});
