import type { IPropertyModel, TypeReference } from '@stainlex/sdk-model';

import type { ITypeScope } from './i-type-scope.js';

/**
 * One part of a composed type, as `ComposedTypeService` compares the parts' properties: the
 * properties a declared model or the composed type itself declares.
 */
export interface IComposedPart {
  /** What names the part in a finding: a declared model's name, or `its own properties`. */
  label: string;
  /** The properties the part declares. */
  properties: readonly IPropertyModel[];
  /** The type of the part's extra properties (its index signature), or `null` when it has none. */
  additionalProperties: TypeReference | null;
  /**
   * The types the part is when it is not an object: the parts no object can merge, and a declared
   * model's own non-object type.
   */
  valueTypes: readonly TypeReference[];
  /**
   * Where the part's properties are written: a declared model's as its spec authors it, the
   * composed type's own in the composed type's position.
   */
  typeScope: ITypeScope;
}
