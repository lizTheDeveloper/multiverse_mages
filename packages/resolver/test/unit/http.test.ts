/*
 * Multiverse Mages — the resolver's HTTP transport: status codes, caps, and two processes agreeing.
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
 * The cross-process test spawns `bin/serve.mjs`, which loads `dist/`, so
 * `npm run typecheck` must have run first — `npm run verify` does that before
 * the suite. Its first test says so by name if `dist/` is missing.
 */

import { spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SOURCE_OFFER, createResolverServer } from '@mm/resolver';
import { ENGAGEMENT_BODY_LIMIT, engagementEnvironment, handleEngagement } from '@mm/scenario';

const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const BIN = fileURLToPath(new URL('../../bin/serve.mjs', import.meta.url));
const DIST = fileURLToPath(new URL('../../dist/index.js', import.meta.url));

const environment = engagementEnvironment();

function body(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    contract: 'mages.engagement/1',
    translation: 'mvee-to-mages/1',
    engagementId: 'mvee:inv-7f3a',
    seed: 'c0ffee00'.repeat(8),
    host: {
      universe: 'mvee:host',
      laws: { paradigms: ['academic', 'divine'] },
      forces: [{ kind: 'warship:frigate', species: 'human', count: 12, strength: 40 }],
    },
    attacker: {
      universe: 'mvee:attacker',
      laws: { paradigms: ['blood'] },
      forces: [{ kind: 'mage', species: 'human', count: 3, strength: 25, paradigm: 'blood' }],
    },
    ...overrides,
  });
}

async function listening(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

async function closed(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}

describe('the HTTP transport', () => {
  let server: Server;
  let base = '';
  const faults: unknown[] = [];

  beforeAll(async () => {
    server = createResolverServer({ environment, onFault: (error) => faults.push(error) });
    base = await listening(server);
  });
  afterAll(async () => {
    await closed(server);
  });

  const post = (text: string | Buffer, path = '/v1/engagements') =>
    fetch(`${base}${path}`, { method: 'POST', body: text, headers: { 'content-type': 'application/json' } });

  it('answers 200 with exactly the bytes the resolver produced', async () => {
    const response = await post(body());
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^application\/json/u);
    expect(await response.text()).toBe(handleEngagement(environment, body()).body);
  });

  it('answers 400 with an error and a field path for a malformed request', async () => {
    const response = await post(body({ seed: 'short' }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ field: '$.seed' });
  });

  it('answers 400 for a body that is not UTF-8', async () => {
    const response = await post(Buffer.from([0x7b, 0xff, 0xfe, 0x7d]));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ field: '$' });
  });

  it('answers 422 for a request the translation cannot carry', async () => {
    const response = await post(
      body({
        host: {
          universe: 'h',
          laws: { paradigms: [] },
          forces: [{ kind: 'starbase', species: 'human', count: 1, strength: 1 }],
        },
      }),
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ field: '$.host.forces[0].kind' });
  });

  it('answers 413 for a body over 64 KiB, and accepts one at the limit', async () => {
    const padded = (size: number): string => {
      const base = body({ engagementId: 'pad' });
      return base.slice(0, -1) + ' '.repeat(size - base.length) + '}';
    };
    const over = await post(padded(ENGAGEMENT_BODY_LIMIT + 1));
    expect(over.status).toBe(413);
    const at = await post(padded(ENGAGEMENT_BODY_LIMIT));
    expect(at.status).toBe(200);
  });

  it('answers 413 without a Content-Length too (a chunked upload)', async () => {
    const chunks = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let index = 0; index < 5; index += 1) controller.enqueue(new Uint8Array(20_000).fill(0x20));
        controller.close();
      },
    });
    const response = await fetch(`${base}/v1/engagements`, {
      method: 'POST',
      body: chunks,
      // undici requires `duplex` for a stream body.
      duplex: 'half',
    });
    expect(response.status).toBe(413);
  });

  it('answers health and the source offer', async () => {
    const health = await fetch(`${base}/v1/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({
      contract: 'mages.engagement/1',
      resolver: { content: environment.content.registry.contentRevision, version: environment.resolverVersion },
      status: 'ok',
      translation: environment.translationName,
    });
    const source = await fetch(`${base}/v1/source`);
    expect(await source.json()).toEqual({ ...SOURCE_OFFER });
    expect(source.headers.get('link')).toContain(SOURCE_OFFER.repository);
  });

  it('answers 404 for an unknown path and 405 for a wrong method', async () => {
    expect((await fetch(`${base}/v1/nothing`)).status).toBe(404);
    const wrong = await fetch(`${base}/v1/engagements`);
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get('allow')).toBe('POST');
    expect((await post('{}', '/v1/health')).status).toBe(405);
  });

  it('answers 500 only for a fault inside the resolver, and reports it', async () => {
    // An environment whose translation names cells its own index lacks: the
    // request is fine, the resolver is broken.
    const broken = createResolverServer({
      environment: { ...environment, cellIds: new Map() },
      onFault: (error) => faults.push(error),
    });
    const brokenBase = await listening(broken);
    try {
      const before = faults.length;
      const response = await fetch(`${brokenBase}/v1/engagements`, { method: 'POST', body: body() });
      expect(response.status).toBe(500);
      expect(faults.length).toBe(before + 1);
      // The same broken server still refuses a malformed request with a 400.
      const malformed = await fetch(`${brokenBase}/v1/engagements`, { method: 'POST', body: '{' });
      expect(malformed.status).toBe(400);
    } finally {
      await closed(broken);
    }
  });
});

describe('two fresh processes', () => {
  it('has a resolver dist to spawn', () => {
    expect(
      existsSync(DIST),
      'packages/resolver/dist is missing. bin/serve.mjs loads dist/ — run `npm run typecheck` first.',
    ).toBe(true);
  });

  async function serve(): Promise<{ child: ChildProcessWithoutNullStreams; base: string }> {
    const child = spawn(process.execPath, [BIN], { cwd: REPO, env: { ...process.env, PORT: '0' } });
    const base = await new Promise<string>((resolve, reject) => {
      let out = '';
      let err = '';
      child.on('error', reject);
      child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString('utf8')));
      child.stdout.on('data', (chunk: Buffer) => {
        out += chunk.toString('utf8');
        const match = /resolver listening on (\d+)/u.exec(out);
        if (match) resolve(`http://127.0.0.1:${match[1] ?? ''}`);
      });
      child.on('exit', (code) => reject(new Error(`resolver exited ${String(code)} before listening: ${err}`)));
    });
    return { child, base };
  }

  it('answer the same request with the same bytes as each other and as this process', async () => {
    const first = await serve();
    const second = await serve();
    try {
      const text = body({ seed: '9'.repeat(64) });
      const [a, b] = await Promise.all(
        [first.base, second.base].map(async (base) => {
          const response = await fetch(`${base}/v1/engagements`, { method: 'POST', body: text });
          expect(response.status).toBe(200);
          return response.text();
        }),
      );
      expect(a).toBe(b);
      expect(a).toBe(handleEngagement(environment, text).body);
    } finally {
      first.child.kill();
      second.child.kill();
    }
  });
});

describe('the package pays for its edges', () => {
  it('declares only workspace dependencies, AGPL, and the right author', () => {
    const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8')) as {
      dependencies: Record<string, string>;
      license: string;
      author: string;
    };
    expect(Object.keys(manifest.dependencies)).toEqual(['@mm/scenario']);
    expect(manifest.license).toBe('AGPL-3.0-or-later');
    expect(manifest.author).toBe('Ann Kelner');
  });
});
