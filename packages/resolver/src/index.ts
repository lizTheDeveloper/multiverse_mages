/*
 * Multiverse Mages — the engagement resolver's HTTP transport.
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
 * `POST /v1/engagements`, `GET /v1/health`, and `GET /v1/source`, over Node's
 * own `http` module.
 *
 * Everything that decides an answer is in `@mm/scenario` (`handleEngagement`).
 * This file decides only what the transport must decide before there is
 * anything to parse — the 64 KiB cap is a 413 the moment it is crossed, not
 * after the whole body has been buffered — and turns a thrown error into a 500.
 * A 5xx therefore means one thing, as the contract asks: the resolver is broken.
 * Nothing the caller sent can produce one.
 *
 * `/v1/source` is the AGPL §13 offer. A caller talking to this service over a
 * network is a user of it, and is owed the source of what answered.
 */

import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';

import {
  ENGAGEMENT_BODY_LIMIT,
  ENGAGEMENT_CONTRACT,
  canonicalJson,
  engagementEnvironment,
  handleEngagement,
} from '@mm/scenario';
import type { EngagementEnvironment } from '@mm/scenario';

/** Where the source of this service is. AGPL-3.0-or-later §13. */
export const SOURCE_OFFER = Object.freeze({
  license: 'AGPL-3.0-or-later',
  repository: 'https://github.com/lizTheDeveloper/multiverse_mages',
  package: 'packages/resolver',
});

export interface ResolverServerOptions {
  /** Defaults to the shipped content and translation, loaded once, now. */
  readonly environment?: EngagementEnvironment;
  /** Where an internal fault is reported. Never the response body. */
  readonly onFault?: (error: unknown) => void;
}

/**
 * Builds the server. Content is loaded here, before `listen`, so the first
 * request does not pay for it and a content error stops the process at start.
 */
export function createResolverServer(options: ResolverServerOptions = {}): Server {
  const environment = options.environment ?? engagementEnvironment();
  const onFault = options.onFault ?? ((error: unknown) => {
    process.stderr.write(`resolver: internal fault: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  });
  const health = canonicalJson({
    status: 'ok',
    contract: ENGAGEMENT_CONTRACT,
    translation: environment.translationName,
    resolver: { version: environment.resolverVersion, content: environment.content.registry.contentRevision },
  });
  const source = canonicalJson(SOURCE_OFFER);

  return createServer((request, response) => {
    const path = (request.url ?? '/').split('?')[0];
    if (path === '/v1/engagements') {
      if (request.method !== 'POST') return methodNotAllowed(response, 'POST');
      return engagements(environment, request, response, onFault);
    }
    if (path === '/v1/health' || path === '/v1/source') {
      if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed(response, 'GET, HEAD');
      return send(response, 200, path === '/v1/health' ? health : source, request.method === 'HEAD');
    }
    return send(response, 404, canonicalJson({ error: 'not found', field: '$' }));
  });
}

function engagements(
  environment: EngagementEnvironment,
  request: IncomingMessage,
  response: ServerResponse,
  onFault: (error: unknown) => void,
): void {
  const declared = Number(request.headers['content-length'] ?? '0');
  if (Number.isFinite(declared) && declared > ENGAGEMENT_BODY_LIMIT) {
    return tooLarge(request, response);
  }
  const chunks: Buffer[] = [];
  let received = 0;
  let refused = false;
  request.on('data', (chunk: Buffer) => {
    if (refused) return;
    received += chunk.length;
    if (received > ENGAGEMENT_BODY_LIMIT) {
      refused = true;
      tooLarge(request, response);
      return;
    }
    chunks.push(chunk);
  });
  request.on('end', () => {
    if (refused) return;
    let text: string;
    try {
      // ignoreBOM keeps a leading U+FEFF in the text, so JSON.parse refuses it: a body that is not JSON is a 400.
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
    } catch {
      return send(response, 400, canonicalJson({ error: 'body is not UTF-8', field: '$' }));
    }
    try {
      const reply = handleEngagement(environment, text);
      send(response, reply.status, reply.body);
    } catch (error) {
      onFault(error);
      send(response, 500, canonicalJson({ error: 'internal fault in the resolver', field: '$' }));
    }
  });
  request.on('error', (error) => {
    if (refused) return;
    refused = true;
    onFault(error);
  });
}

function tooLarge(request: IncomingMessage, response: ServerResponse): void {
  send(
    response,
    413,
    canonicalJson({ error: `body is over ${String(ENGAGEMENT_BODY_LIMIT)} bytes`, field: '$' }),
  );
  // Stop reading: the rest of an oversized body is not worth the bandwidth.
  request.resume();
}

function methodNotAllowed(response: ServerResponse, allow: string): void {
  response.setHeader('Allow', allow);
  send(response, 405, canonicalJson({ error: 'method not allowed', field: '$' }));
}

function send(response: ServerResponse, status: number, body: string, headOnly = false): void {
  if (response.headersSent) return;
  const bytes = Buffer.from(body, 'utf8');
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(bytes.length),
    // A refused upload is closed rather than drained.
    ...(status === 413 ? { Connection: 'close' } : {}),
    Link: `<${SOURCE_OFFER.repository}>; rel="source"`,
  });
  response.end(headOnly ? undefined : bytes);
}
