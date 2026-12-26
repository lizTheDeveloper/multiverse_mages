#!/usr/bin/env node
/*
 * Multiverse Mages — runs the engagement resolver service.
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
 * `PORT=8500 node packages/resolver/bin/serve.mjs`
 *
 * Loads `dist/`, so `npm run typecheck` must have run. `PORT` defaults to 8500;
 * `PORT=0` binds a free port. Prints one line, `resolver listening on <port>`,
 * once it is accepting, which is what a supervisor or a test waits for.
 */

import process from 'node:process';

import { createResolverServer } from '../dist/index.js';

const raw = process.env.PORT ?? '8500';
const port = Number(raw);
if (!/^[0-9]+$/u.test(raw) || port > 65535) {
  process.stderr.write(`PORT must be an integer from 0 to 65535, not "${raw}"\n`);
  process.exit(2);
}

const server = createResolverServer();
server.listen(port, () => {
  const address = server.address();
  const bound = typeof address === 'object' && address !== null ? address.port : port;
  process.stdout.write(`resolver listening on ${String(bound)}\n`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
