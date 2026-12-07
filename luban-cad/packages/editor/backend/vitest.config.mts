/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Vitest configuration for editor-backend package.
 *
 * Tests live in test/ and import src/ directly (no StandaloneDb, no host
 * startup). lib/ is the tsc output and must never be collected: a stale or
 * externally built lib/ would otherwise run the same test twice.
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    exclude: ['node_modules/', 'lib/'],
  },
});
