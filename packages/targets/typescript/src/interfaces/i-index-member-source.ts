import type { TypeReference } from '@stainlex/sdk-model';

import type { ITypeScope } from './i-type-scope.js';

/**
 * One type an index signature must cover: the extras' type, or a property's type with whether the
 * property is optional.
 */
export interface IIndexMemberSource {
  /** The type to cover. */
  type: TypeReference;
  /** Where the type is written: a declared model's properties as its spec authors them. */
  typeScope: ITypeScope;
  /** Whether the property is optional, so `undefined` is also a member. */
  isOptional: boolean;
}
