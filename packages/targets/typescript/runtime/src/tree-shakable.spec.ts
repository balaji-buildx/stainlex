import { describe, expect, it, vi } from 'vitest';

import { APIResource } from './core/resource';
import { createClient } from './tree-shakable';

// The generated `src/client.ts` holds the client class; the runtime has only its base, which is what
// `createClient` builds.
vi.mock('./client', async () => import('./client-base'));

class BaseCharacters extends APIResource {
  static override readonly _key: readonly ['characters'] = Object.freeze(['characters'] as const);
}

class BaseLogo extends APIResource {
  static override readonly _key: readonly ['teams', 'logo'] = Object.freeze(['teams', 'logo'] as const);
}

class BaseTeams extends APIResource {
  static override readonly _key: readonly ['teams'] = Object.freeze(['teams'] as const);
}

class Teams extends BaseTeams {
  logo = new BaseLogo(this._client);
}

const options = { baseURL: 'http://127.0.0.1:4010' };

describe('createClient (F21, M5c task 507)', () => {
  it('builds a client with exactly the resources it was given', () => {
    const client = createClient({ ...options, resources: [BaseCharacters] });

    expect(client.characters).toBeInstanceOf(BaseCharacters);
    expect(Object.keys(client)).toContain('characters');
    expect('teams' in client).toBe(false);
  });

  it('hangs a sub-resource under a namespace made from its key path', () => {
    const client = createClient({ ...options, resources: [BaseLogo] });

    expect(client.teams.logo).toBeInstanceOf(BaseLogo);
  });

  it('merges a namespace made for a sub-resource into the parent resource given after it', () => {
    const client = createClient({ ...options, resources: [BaseLogo, BaseTeams] });

    expect(client.teams).toBeInstanceOf(BaseTeams);
    expect(client.teams.logo).toBeInstanceOf(BaseLogo);
  });

  it('keeps the sub-resources of a full resource class', () => {
    const client = createClient({ ...options, resources: [Teams] });

    expect(client.teams.logo).toBeInstanceOf(BaseLogo);
  });

  it('refuses two resources with the same key path', () => {
    expect(() => createClient({ ...options, resources: [BaseCharacters, BaseCharacters] })).toThrow(
      new TypeError('Resource at characters already exists!'),
    );
  });

  it('refuses a resource class that has no key', () => {
    class Keyless extends APIResource {}

    expect(() => createClient({ ...options, resources: [Keyless] })).toThrow(TypeError);
  });
});
