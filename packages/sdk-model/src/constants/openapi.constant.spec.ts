import { describe, expect, it } from 'vitest';

import { isJsonMediaType } from './openapi.constant.js';

describe('isJsonMediaType', () => {
  it('application/vnd.api+json; charset=UTF-8 is JSON', () => {
    expect(isJsonMediaType('application/vnd.api+json; charset=UTF-8')).toBe(true);
  });

  it('reads application/json with parameters and in any case as JSON', () => {
    expect(isJsonMediaType('application/json')).toBe(true);
    expect(isJsonMediaType('Application/JSON; charset=utf-8')).toBe(true);
    expect(isJsonMediaType(' application/problem+json ')).toBe(true);
  });

  it('reads every other media type as not JSON', () => {
    expect(isJsonMediaType('application/x-jsonl')).toBe(false);
    expect(isJsonMediaType('application/jsonp')).toBe(false);
    expect(isJsonMediaType('text/json+plain')).toBe(false);
    expect(isJsonMediaType('multipart/form-data')).toBe(false);
    expect(isJsonMediaType('application/octet-stream')).toBe(false);
  });
});
