import { UnwritableShapeKind } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { toUnwritableShape } from './unwritable-shape-owners.constant.js';

const everyKind = Object.values(UnwritableShapeKind);

describe('toUnwritableShape owners (ruling R29)', () => {
  it('names an owner for every kind', () => {
    const unowned = everyKind.filter((kind) => toUnwritableShape(kind, null, kind).owner === '');

    expect(everyKind.length).toBeGreaterThan(0);
    expect(unowned).toEqual([]);
  });

  it('names no owner in M1b, which is closed (task 48)', () => {
    const ownedByM1b = everyKind
      .map((kind) => ({ kind, owner: toUnwritableShape(kind, null, kind).owner }))
      .filter(({ owner }) => owner.includes('(M1b)'));

    expect(ownedByM1b).toEqual([]);
  });
});
