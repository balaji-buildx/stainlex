import { describe, expect, it } from 'vitest';

import type { Fetch, RequestInfo, RequestInit, Response } from './builtin-types';

describe('internal/builtin-types', () => {
  it('the runtime exports Fetch from internal/builtin-types, taking what the global fetch takes', async () => {
    const seen: RequestInfo[] = [];
    const fetch: Fetch = (input: RequestInfo, init?: RequestInit): Promise<Response> => {
      seen.push(input);
      return Promise.resolve(new Response(init?.method ?? 'GET'));
    };

    const answer = await fetch(new URL('https://api.example.invalid/x'), { method: 'POST' });

    expect(await answer.text()).toBe('POST');
    expect(seen[0] instanceof URL ? seen[0].href : seen[0]).toBe('https://api.example.invalid/x');
  });
});
