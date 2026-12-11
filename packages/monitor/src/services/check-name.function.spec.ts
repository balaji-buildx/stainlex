import { describe, expect, it } from 'vitest';

import { toSlug, toUniqueSlugs } from './check-name.function.js';

describe('check names (final review B-I3)', () => {
  it('slugs a name', () => {
    expect(toSlug('Login (prod)')).toBe('login-prod');
  });

  it('suffixes colliding slugs in order and falls back for an empty one', () => {
    expect(
      toUniqueSlugs(['Health', 'health', 'Login (prod)', 'Login prod', 'Привет'], 'test'),
    ).toEqual(['health', 'health-2', 'login-prod', 'login-prod-2', 'test-5']);
  });

  it('names generated resources the same way', () => {
    expect(toUniqueSlugs(['Cards', 'cards', ''], 'resource')).toEqual([
      'cards',
      'cards-2',
      'resource-3',
    ]);
  });
});
