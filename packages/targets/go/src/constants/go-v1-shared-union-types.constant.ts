import { PrimitiveKind } from '@stainlex/sdk-model';

import type { IGoV1SharedUnionType } from '../interfaces/i-go-v1-shared-union-type.js';

/**
 * The v1 `shared` type that carries each primitive union variant, in the order `shared/union.go`
 * declares them.
 *
 * @remarks
 * - `UnionString` (`gjson.String`), `UnionInt` and `UnionFloat` (both `gjson.Number`):
 *   L:shared/union.go:14-28@008aeaf and L:authrulev2.go:4527-4538@008aeaf; O has no union.
 * - `UnionBool` is registered twice, under `gjson.True` and `gjson.False`
 *   (K:recipientpreference.go:140-147@4b86a0d; K:shared/union.go:14@4b86a0d).
 * - The declaration order is UNCONFIRMED. K declares `UnionString` before `UnionBool`, and L declares
 *   `UnionString`, `UnionInt`, `UnionFloat` in that order; no pin has both a bool and a number. This
 *   order keeps both. `UnionTime` (L:shared/union.go:9@008aeaf) is not written, because a primitive
 *   with a `format` is not yet a v1 type.
 */
export const goV1SharedUnionTypes: ReadonlyMap<PrimitiveKind, IGoV1SharedUnionType> = new Map([
  [
    PrimitiveKind.string,
    {
      name: 'UnionString',
      underlyingType: 'string',
      zeroValue: '""',
      typeFilters: ['gjson.String'],
    },
  ],
  [
    PrimitiveKind.boolean,
    {
      name: 'UnionBool',
      underlyingType: 'bool',
      zeroValue: 'false',
      typeFilters: ['gjson.True', 'gjson.False'],
    },
  ],
  [
    PrimitiveKind.integer,
    { name: 'UnionInt', underlyingType: 'int64', zeroValue: '0', typeFilters: ['gjson.Number'] },
  ],
  [
    PrimitiveKind.number,
    {
      name: 'UnionFloat',
      underlyingType: 'float64',
      zeroValue: '0',
      typeFilters: ['gjson.Number'],
    },
  ],
]);
