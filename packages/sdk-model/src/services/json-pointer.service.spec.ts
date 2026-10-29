import { describe, expect, it } from 'vitest';

import { JsonPointerService } from './json-pointer.service.js';

const jsonPointerService = new JsonPointerService();

describe('JsonPointerService', () => {
  it('escapes ~ before / in each segment', () => {
    expect(jsonPointerService.format(['paths', '/internal/health', 'get'])).toBe(
      '/paths/~1internal~1health/get',
    );
    expect(jsonPointerService.format(['components', 'schemas', 'a~b/c'])).toBe(
      '/components/schemas/a~0b~1c',
    );
  });
});
