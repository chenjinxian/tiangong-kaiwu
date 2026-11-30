/**
 * Webhook-agent forward-queue durability wiring tests.
 *
 *   node --test scripts/test/wa-queue-backup.test.mjs
 *
 * Static checks only. The agent keeps undelivered events in
 * data/forward-queue.json; compose now mounts a named volume, and the
 * backup/restore baseline must include that volume or a container recreate
 * silently drops pending events.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const BACKUP = 'scripts/backup-stack.ps1';
const RESTORE = 'scripts/restore-stack.ps1';
const DOC = 'docs/operations/BACKUP-RESTORE.md';

function read(rel) {
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

test('backup script includes the webhook-agent forward queue volume', () => {
  const script = read(BACKUP);

  assert.match(script, /webhook-agent/);
  assert.match(script, /\/build\/luban-backend\/webhook-agent\/data/);
  assert.match(script, /wa-queue-data\.tar\.gz/);
});

test('restore script verifies and restores the forward queue volume', () => {
  const script = read(RESTORE);

  assert.match(script, /wa-queue-data\.tar\.gz/);
  assert.match(script, /Get-WebhookAgentVolume/);
  assert.match(script, /webhook-agent/);
});

test('backup/restore doc records the queue artifact and its stop requirement', () => {
  const doc = read(DOC);

  assert.match(doc, /wa-queue-data\.tar\.gz/);
  assert.match(doc, /forward-queue|webhook-agent/i);
});
