import { describe, expect, it } from 'vitest';

import { deriveMethods, toSnakeCase, writeBenchmarkConfig } from './derive-benchmark-config.ts';
import type { IBenchmarkSpec } from './interfaces/i-benchmark-spec.js';

const spec: IBenchmarkSpec = {
  components: {},
  paths: {
    '/zones': {
      get: { operationId: 'zones-list-zones', tags: ['Zone Management'] },
      post: { operationId: 'zonesCreateZone', tags: ['Zone Management'] },
    },
    '/zones/{zone_id}': {
      get: { operationId: 'zones-list-zones', tags: ['zone-management'] },
      delete: { operationId: 'Zones_deleteZone', tags: ['Other'] },
    },
  },
};

describe('toSnakeCase', () => {
  it('splits camelCase and turns every other run of characters into one underscore', () => {
    expect(toSnakeCase('zonesCreateZone')).toBe('zones_create_zone');
    expect(toSnakeCase('Access short-lived certificate CAs')).toBe(
      'access_short_lived_certificate_cas',
    );
    expect(toSnakeCase('Zones_deleteZone')).toBe('zones_delete_zone');
  });

  it('refuses text with no letters or digits, because a resource or method needs a name', () => {
    expect(() => toSnakeCase('--')).toThrow('no letters or digits');
  });
});

describe('deriveMethods', () => {
  it('derives one method per operation, in the spec path and verb order', () => {
    expect(deriveMethods(spec).map(({ verb, path }) => `${verb} ${path}`)).toEqual([
      'get /zones',
      'post /zones',
      'get /zones/{zone_id}',
      'delete /zones/{zone_id}',
    ]);
  });

  it('names the resource after the first tag and the method after the operationId', () => {
    expect(deriveMethods(spec)[1]).toEqual({
      resourceName: 'zone_management',
      methodName: 'zones_create_zone',
      verb: 'post',
      path: '/zones',
    });
  });

  it('merges tags that snake_case alike into one resource and numbers a clashing method name', () => {
    const [firstList, , secondList] = deriveMethods(spec);

    expect(firstList?.resourceName).toBe('zone_management');
    expect(secondList?.resourceName).toBe('zone_management');
    expect(firstList?.methodName).toBe('zones_list_zones');
    expect(secondList?.methodName).toBe('zones_list_zones_2');
  });

  it('derives the same methods from the same spec', () => {
    expect(deriveMethods(spec)).toEqual(deriveMethods(spec));
  });
});

describe('writeBenchmarkConfig', () => {
  it('declares each method as `<verb> <path>` under its resource, and one TypeScript target', () => {
    const config = writeBenchmarkConfig(deriveMethods(spec));

    expect(config).toContain('zone_management:\n    methods:\n      zones_list_zones: get /zones');
    expect(config).toContain('      zones_list_zones_2: get /zones/{zone_id}');
    expect(config).toContain(
      '  other:\n    methods:\n      zones_delete_zone: delete /zones/{zone_id}',
    );
    expect(config).toContain('typescript:');
  });

  it('binds one non-nullable client option to each credential scheme, so tests send a credential', () => {
    const config = writeBenchmarkConfig(deriveMethods(spec));

    for (const name of ['api_token', 'api_key', 'api_email']) {
      expect(config).toContain(
        `    ${name}:
      type: string
      auth:
        security_scheme: ${name}`,
      );
    }
    expect(config).not.toContain('nullable');
  });
});
