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

describe('FieldSelectionService: the refusals, each a value with no valid derivation (rulings D2-c, D4-b)', () => {
  const service = new FieldSelectionService();

  it.each([
    [{ undeclaredRequired: ['ips'] }, 'an object whose required ips no property declares'],
    [{ minProperties: 4 }, 'an object of at least 4 properties, more than it can be given'],
    [{ maxProperties: 1 }, 'an object of at most 1 properties with more required'],
    [
      { requiredAlternatives: [{ alternatives: [['host'], ['url']], isExclusive: true }] },
      'an object that needs host, or url, which no property gives',
    ],
    [
      { forbiddenSets: [['name', 'tag']] },
      'an object whose required name, tag are forbidden together',
    ],
  ])('refuses %j as %s', (constraints, refusal) => {
    const selection = service.selectFields(fields, { ...noConstraints, ...constraints }, true, []);

    expect(selection.refusal).toBe(refusal);
  });

  it('refuses nothing when the keywords are met', () => {
    expect(service.selectFields(fields, noConstraints, false, [])).toEqual({
      fields: [field('name', true), field('tag', true)],
      refusal: null,
    });
  });
});
