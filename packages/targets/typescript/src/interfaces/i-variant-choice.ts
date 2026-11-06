import type { IUnionTypeReference } from '@stainlex/sdk-model';

import type { IComposedTypeSource } from './i-composed-type-source.js';
import type { IVariantOption } from './i-variant-option.js';

/** A union whose value a test chooses, and the ways it can fill it (`TestValueVariantService`). */
export interface IVariantChoice {
  /** The union: whether it is exclusive, and the variants a value is matched against. */
  union: IUnionTypeReference;
  /** The options, in spec order. */
  options: readonly IVariantOption[];
  /**
   * The object the union is a part of, whose own properties and keywords every value must satisfy
   * too, when an object variant is merged into it (T7); `null` for a value typed as the union.
   */
  holder: IComposedTypeSource | null;
}
