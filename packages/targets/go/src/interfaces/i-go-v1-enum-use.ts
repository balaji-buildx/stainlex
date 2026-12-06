import type { IEnumTypeReference } from '@stainlex/sdk-model';

/**
 * One place a v1 SDK writes a string enum: a declared enum model, or an inline enum of a model's
 * property or a method's params field, the field's own or its list's items (457-E).
 */
export interface IGoV1EnumUse {
  /** The enum. */
  type: IEnumTypeReference;
  /** The Go type it is written as, for example `ShippingMethod` or `CardNewParamsKind`. */
  enumName: string;
  /** The JSON pointer of the spec node it comes from, or `null`. */
  specPointer: string | null;
  /**
   * Its doc comment's text, or `null`: an inline enum's field's description; none for a list's items,
   * whose own description the SDK model does not carry (`V1InlineEnumService.listInlineEnums`).
   */
  description: string | null;
}
