import { describe, expect, it } from 'vitest';

import { BaseStainlexClient } from './client-base';
import type { Fetch } from './internal/builtin-types';

/** A client built from the template's stand-ins. */
class StandInClient extends BaseStainlexClient {}

/** Exposes `buildURL`'s query argument, typed as the published SDK types it. */
class QueryProbeClient extends BaseStainlexClient {
  /** Builds a URL from a query typed `Record<string, unknown>`. */
  buildWithRecord(query: Record<string, unknown>): string {
    return this.buildURL('/items', query);
  }
}

describe('BaseStainlexClient, the published request-option shape', () => {
  it("lets a call's method option replace the method it sends with, as RequestOptions#method does", async () => {
    const methods: string[] = [];
    const fetch: Fetch = (_url, init) => {
      methods.push(init?.method ?? '');
      return Promise.resolve(new Response('{}', { headers: { 'content-type': 'application/json' } }));
    };
    const client = new StandInClient({ bearerToken: 'key', baseURL: 'https://api.example.invalid', fetch });

    await client.get('/items', { method: 'post', body: {} });

    expect(methods).toEqual(['POST']);
  });

  it('builds a URL from a query typed Record<string, unknown>', () => {
    const client = new QueryProbeClient({ bearerToken: 'key', baseURL: 'https://api.example.invalid' });

    expect(client.buildWithRecord({ limit: 2 })).toBe('https://api.example.invalid/items?limit=2');
  });
});
