import { describe, expect, it } from 'vitest';

import { deriveMethods } from './derive-benchmark-config.ts';
import type { IBenchmarkSpec } from './interfaces/i-benchmark-spec.js';
import { pruneUnwritableMethods } from './prune-benchmark-methods.ts';

/**
 * A spec whose operations reach the schema `leaf` in different ways: `/direct` refers to it, `/deep`
 * refers to `wrapper`, which refers to `leaf`, `/inherited` gets it only from its path's own
 * `parameters`, and `/clean` never reaches it.
 */
const spec: IBenchmarkSpec = {
  components: {
    schemas: {
      leaf: { type: 'string' },
      wrapper: { type: 'object', properties: { value: { $ref: '#/components/schemas/leaf' } } },
      other: { type: 'string' },
    },
  },
  paths: {
    '/direct': {
      get: {
        operationId: 'direct',
        tags: ['t'],
        responses: { 200: { schema: { $ref: '#/components/schemas/leaf' } } },
      },
    },
    '/deep': {
      get: {
        operationId: 'deep',
        tags: ['t'],
        responses: { 200: { schema: { $ref: '#/components/schemas/wrapper' } } },
      },
    },
    '/inherited': {
      parameters: [{ name: 'q', in: 'query', schema: { $ref: '#/components/schemas/wrapper' } }],
      get: { operationId: 'inherited', tags: ['t'] },
      post: { operationId: 'inheritedPost', tags: ['t'] },
    },
    '/clean': {
      get: {
        operationId: 'clean',
        tags: ['t'],
        responses: { 200: { schema: { $ref: '#/components/schemas/other' } } },
      },
      post: { operationId: 'cleanPost', tags: ['t'] },
    },
  },
};

const methods = deriveMethods(spec);

/** The names of the methods that remain after pruning at the pointers. */
function pruneToNames(...pointers: string[]): string[] {
  return pruneUnwritableMethods(spec, methods, pointers).map(({ methodName }) => methodName);
}

describe('pruneUnwritableMethods', () => {
  it('keeps every method when nothing is flagged', () => {
    expect(pruneToNames()).toHaveLength(methods.length);
  });

  it('prunes only the one method a pointer into its operation names', () => {
    expect(pruneToNames('/paths/~1clean/get/responses/200')).toEqual([
      'direct',
      'deep',
      'inherited',
      'inherited_post',
      'clean_post',
    ]);
  });

  it('prunes the one method whose security names an undefined scheme (a Security/SchemeNotFound pointer)', () => {
    expect(pruneToNames('/paths/~1clean/get/security/0/Undefined')).not.toContain('clean');
    expect(pruneToNames('/paths/~1clean/get/security/0/Undefined')).toContain('clean_post');
  });

  it('prunes the methods that reach a flagged schema directly, through another schema, or from their path parameters', () => {
    expect(pruneToNames('/components/schemas/leaf/type')).toEqual(['clean', 'clean_post']);
  });

  it('prunes every verb of a path when the pointer is into the path but not into one verb', () => {
    expect(pruneToNames('/paths/~1clean/parameters/0')).not.toContain('clean');
    expect(pruneToNames('/paths/~1clean/parameters/0')).not.toContain('clean_post');
    expect(pruneToNames('/paths/~1clean/parameters/0')).toContain('direct');
  });

  it('ignores a pointer that is neither into a path nor into a reusable part', () => {
    expect(pruneToNames('/info/title')).toHaveLength(methods.length);
  });
});
