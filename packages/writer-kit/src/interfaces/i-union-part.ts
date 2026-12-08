import type { IUnionTypeReference } from '@stainlex/sdk-model';

import type { IComposedTypeSource } from './i-composed-type-source.js';

/**
 * A union of objects among the parts an object cannot merge, which a test value merges in as one
 * variant (`ObjectVariantService.mergeVariant`).
 */
export interface IUnionPart {
  /** The object that composes the union. */
  source: IComposedTypeSource;
  /** Where the union is among the object's `unmergedTypes`. */
  unionIndex: number;
  /** The union. */
  union: IUnionTypeReference;
}
