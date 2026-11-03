import { describe, expect, it } from 'vitest';

import { KeyPathService } from './key-path.service.js';

describe('KeyPathService', () => {
  const keyPathService = new KeyPathService();

  it('a subresources map under a resource is an ancestor of every resources.* pattern', () => {
    expect(
      keyPathService.isAncestorOf('resources.*.methods', ['resources', 'a', 'subresources']),
    ).toBe(true);
    expect(
      keyPathService.isAncestorOf('resources.*.methods', [
        'resources',
        'a',
        'subresources',
        'b',
        'subresources',
      ]),
    ).toBe(true);
  });

  it('a subresources key anywhere else is not a subresources map', () => {
    expect(keyPathService.isAncestorOf('resources.*.methods', ['subresources'])).toBe(false);
    expect(
      keyPathService.isAncestorOf('resources.*.methods', [
        'resources',
        'a',
        'methods',
        'subresources',
      ]),
    ).toBe(false);
  });

  it('reads a single pagination scheme as the first item of the list form (F13)', () => {
    expect(keyPathService.matches('pagination[].name', ['pagination', 'name'])).toBe(true);
    expect(keyPathService.matches('pagination[].request', ['pagination', 'request'])).toBe(true);
    expect(keyPathService.matches('pagination[].name', ['pagination', '[1]', 'name'])).toBe(true);
    expect(keyPathService.matches('environments.*', ['environments', 'name'])).toBe(true);
  });
});
