// Copyright (C) 2026 Ann Kelner. AGPL-3.0-or-later.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['ui/app/**/*.test.js'],
  },
});
