import type { IObjectConstraintsModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import type { ITestField } from '../interfaces/i-test-field.js';
import { FieldSelectionService } from './field-selection.service.js';

/** No keyword at all, for a test to override one. */
const noConstraints: IObjectConstraintsModel = {
  minProperties: null,
  maxProperties: null,
  undeclaredRequired: [],
  requiredAlternatives: [],
  forbiddenSets: [],
  composedRequired: [],
};

/** A field of an object. */
function field(wireName: string, isRequired: boolean): ITestField {
  return { wireName, isRequired, isReadOnly: false };
}

const fields = [field('name', true), field('tag', true), field('note', false)];

describe('FieldSelectionService: which refusals are omittable (ruling D2-c)', () => {
  const service = new FieldSelectionService();

  it.each([
    ['a required name no property declares', { undeclaredRequired: ['ips'] }],
    ['a minProperties the object cannot reach', { minProperties: 4 }],
    ['more required properties than maxProperties', { maxProperties: 1 }],
  ])('makes %s omittable', (_rule, constraints) => {
    const selection = service.selectFields(fields, { ...noConstraints, ...constraints }, true, []);

    expect(selection.refusal).not.toBeNull();
    expect(selection.isOmittable).toBe(true);
  });

  it('keeps a set of alternative required names no property gives a refusal that blocks the target', () => {
    const selection = service.selectFields(
      fields,
      {
        ...noConstraints,
        requiredAlternatives: [{ alternatives: [['host'], ['url']], isExclusive: true }],
      },
      true,
      [],
    );

    expect(selection.refusal).toBe('an object that needs host, or url, which no property gives');
    expect(selection.isOmittable).toBe(false);
  });

  it('is not omittable when nothing is refused', () => {
    expect(service.selectFields(fields, noConstraints, false, [])).toEqual({
      fields: [field('name', true), field('tag', true)],
      refusal: null,
      isOmittable: false,
    });
  });
});
