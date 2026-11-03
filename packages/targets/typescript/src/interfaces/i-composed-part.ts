import type { IPropertyModel } from '@stainlex/sdk-model';

/**
 * One part of a composed type, as `ComposedTypeService` compares the parts' properties: the
 * properties a declared model or the composed type itself declares.
 */
export interface IComposedPart {
  /** What names the part in a finding: a declared model's name, or `its own properties`. */
  label: string;
  /** The properties the part declares. */
  properties: readonly IPropertyModel[];
}
