import type { IEnumTypeReference } from '@stainlex/sdk-model';

/**
 * One place a v1 SDK writes a string enum: a declared enum model, or an inline enum of a model's
 * property or a method's body field.
 */
export interface IGoV1EnumUse {
  /** The enum. */
  type: IEnumTypeReference;
  /** The Go type it is written as, for example `ShippingMethod` or `CardNewParamsKind`. */
  enumName: string;
  /** The JSON pointer of the spec node it comes from, or `null`. */
  specPointer: string | null;
}
