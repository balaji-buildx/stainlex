import { describe, expect, it } from 'vitest';

import type { IOpenApiSchema } from '../interfaces/i-openapi-schema.js';
import { listForbiddenPropertySets } from './forbidden-property-set.constant.js';

describe('listForbiddenPropertySets', () => {
  it('reads a not with required as one set', () => {
    expect(
      listForbiddenPropertySets({ type: 'object', required: ['a', 'b'], description: 'No.' }),
    ).toEqual([['a', 'b']]);
  });

  it('reads a not of an anyOf of required forms as one set per entry (not (A or B) is not A and not B)', () => {
    const not: IOpenApiSchema = {
      type: 'object',
      anyOf: [
        { type: 'object', properties: { a: { type: 'integer' } }, required: ['a'] },
        { required: ['b'] },
      ],
    };

    expect(listForbiddenPropertySets(not)).toEqual([['a'], ['b']]);
  });

  it('does not model an anyOf with an entry that is not a forbidden set, though the same anyOf of sets is', () => {
    expect(
      listForbiddenPropertySets({ anyOf: [{ required: ['a'] }, { required: ['b'] }] }),
    ).toEqual([['a'], ['b']]);
    expect(listForbiddenPropertySets({ anyOf: [{ required: ['a'] }, { type: 'string' }] })).toEqual(
      [],
    );
  });

  it('does not model an empty anyOf, an anyOf beside required or another keyword, or a oneOf, though a bare anyOf of sets is', () => {
    expect(listForbiddenPropertySets({ anyOf: [{ required: ['a'] }] })).toEqual([['a']]);
    expect(listForbiddenPropertySets({ anyOf: [] })).toEqual([]);
    expect(listForbiddenPropertySets({ required: ['a'], anyOf: [{ required: ['b'] }] })).toEqual(
      [],
    );
    expect(listForbiddenPropertySets({ anyOf: [{ required: ['a'] }], minProperties: 1 })).toEqual(
      [],
    );
    expect(
      listForbiddenPropertySets({ oneOf: [{ required: ['a'] }, { required: ['b'] }] }),
    ).toEqual([]);
  });

  it('does not model a boolean or an enum, though a required set beside them is', () => {
    expect(listForbiddenPropertySets({ required: ['a'] })).toEqual([['a']]);
    expect(listForbiddenPropertySets(true)).toEqual([]);
    expect(listForbiddenPropertySets({ enum: ['red'] })).toEqual([]);
  });
});
