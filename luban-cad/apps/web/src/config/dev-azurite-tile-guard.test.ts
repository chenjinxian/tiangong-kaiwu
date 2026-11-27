import { describe, expect, it } from 'vitest';
import { isDevAzuriteTilePath } from './dev-azurite-tile-guard';

describe('isDevAzuriteTilePath', () => {
  it.each([
    '/azurite/devstoreaccount1/imodel-1/tiles/tree/guid/content',
    '/azurite/devstoreaccount1/imodel-1/tiles/tree/guid/content?sv=1&sig=abc',
    '/azurite/acct/container/tiles/',
  ])('allows tile cache path %s', (url) => {
    expect(isDevAzuriteTilePath(url)).toBe(true);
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
