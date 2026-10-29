import { describe, expect, it } from 'vitest';

import { SpecPointerService } from './spec-pointer.service.js';

describe('SpecPointerService', () => {
  const service = new SpecPointerService();

  it('escapes ~ before / when formatting', () => {
    expect(service.format(['paths', '/a~b', 'get'])).toBe('/paths/~1a~0b/get');
    expect(service.format([])).toBe('');
  });

  it('unescapes ~1 before ~0 when parsing, so ~01 reads as a literal ~1', () => {
    expect(service.parse('/paths/~1a~0b/get')).toEqual(['paths', '/a~b', 'get']);
    expect(service.parse('/~01')).toEqual(['~1']);
    expect(service.parse('')).toEqual([]);
    expect(service.parse('paths')).toBeNull();
  });
});
