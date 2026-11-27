import { describe, expect, it } from 'vitest';
import { isDevAzuriteTilePath } from './dev-azurite-tile-guard';

describe('isDevAzuriteTilePath', () => {
  it.each([
    '/azurite/devstoreaccount1/imodel-1/tiles/tree/guid/content',
    '/azurite/devstoreaccount1/imodel-1/tiles/tree/guid/content?sv=1&sig=abc',
    '/azurite/acct/container/tiles/tree/guid/content?sv=1&spr=https%2Chttp&sig=abc',
    '/azurite/acct/container/tiles/',
  ])('allows tile cache path %s', (url) => {
    expect(isDevAzuriteTilePath(url)).toBe(true);
  });

  it.each([
    '/azurite/acct/container/tiles/../secret',
    '/azurite/acct/container/tiles/../../secret',
    '/azurite/acct/container/tiles/.',
    '/azurite/acct/container/tiles/%2e%2e/secret',
    '/azurite/acct/container/tiles/%2E%2E/secret',
    '/azurite/acct/container/tiles/a%2fb',
    '/azurite/acct/container/tiles/a%5cb',
    '/azurite/acct/container/tiles/a\\b',
    '/azurite/../acct/container/tiles/x',
    '/azurite//container/tiles/x',
    '//azurite/acct/container/tiles/x',
  ])('blocks traversal/encoded path %s', (url) => {
    expect(isDevAzuriteTilePath(url)).toBe(false);
  });

  it.each([
    '/azurite',
    '/azurite/',
    '/azurite/devstoreaccount1',
    '/azurite/devstoreaccount1/imodel-1',
    '/azurite/devstoreaccount1/imodel-1/baseline.bim.bcv',
    '/azurite/devstoreaccount1/imodel-1/manifest.bcv?sv=1&sig=abc',
    '/azurite/devstoreaccount1/imodel-1/tiles',
    '/azurite/devstoreaccount1/imodel-1/TILES/tree',
    '/other/devstoreaccount1/imodel-1/tiles/tree',
    '',
    undefined,
  ])('blocks non-tile path %s', (url) => {
    expect(isDevAzuriteTilePath(url)).toBe(false);
  });
});
