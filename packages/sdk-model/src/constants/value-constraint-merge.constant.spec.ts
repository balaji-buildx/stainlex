import { describe, expect, it } from 'vitest';

import type { IValueConstraintsModel } from '../interfaces/i-value-constraints-model.js';
import { mergeStrictestConstraints } from './value-constraint-merge.constant.js';

/** Constraints that state only what is given. */
const stating = (stated: Partial<IValueConstraintsModel>): IValueConstraintsModel => ({
  minimum: null,
  maximum: null,
  isMinimumExclusive: false,
  isMaximumExclusive: false,
  minLength: null,
  maxLength: null,
  pattern: null,
  ...stated,
});

describe('mergeStrictestConstraints (D2-b)', () => {
  it('is null for no constraints', () => {
    expect(mergeStrictestConstraints([], null)).toBeNull();
  });

  it('takes the larger minimum and the smaller maximum', () => {
    expect(
      mergeStrictestConstraints(
        [stating({ minimum: 1, maximum: 10 }), stating({ minimum: 3, maximum: 7 })],
        null,
      ),
    ).toMatchObject({ minimum: 3, maximum: 7 });
  });

  it('at an equal bound takes the exclusive one, and at a full tie the first', () => {
    const exclusive = mergeStrictestConstraints(
      [
        stating({ minimum: 2, maximum: 5 }),
        stating({ minimum: 2, isMinimumExclusive: true, maximum: 5, isMaximumExclusive: true }),
      ],
      null,
    );
    const tie = mergeStrictestConstraints(
      [
        stating({ minimum: 2, isMinimumExclusive: true }),
        stating({ minimum: 2, isMinimumExclusive: true }),
      ],
      null,
    );

    expect(exclusive).toMatchObject({
      minimum: 2,
      isMinimumExclusive: true,
      maximum: 5,
      isMaximumExclusive: true,
    });
    expect(tie).toMatchObject({ minimum: 2, isMinimumExclusive: true });
  });

  it('takes the larger minLength and the smaller maxLength, and only the bounds stated', () => {
    expect(
      mergeStrictestConstraints(
        [stating({ minLength: 1, maxLength: 32 }), stating({ minLength: 32 })],
        null,
      ),
    ).toEqual(stating({ minLength: 32, maxLength: 32 }));
  });

  it('carries the pattern the caller gives, whatever the parts say', () => {
    expect(
      mergeStrictestConstraints([stating({ pattern: '^a$' }), stating({ pattern: '^b$' })], '^c$'),
    ).toMatchObject({ pattern: '^c$' });
  });
});
