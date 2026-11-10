import { describe, expect, it } from 'vitest';

import * as shims from './shims';
import { ReadableStreamToAsyncIterable } from './stream-utils';

describe('internal/stream-utils', () => {
  it('holds ReadableStreamToAsyncIterable, which internal/shims re-exports', () => {
    expect(shims.ReadableStreamToAsyncIterable).toBe(ReadableStreamToAsyncIterable);
  });
});
