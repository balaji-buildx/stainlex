import type { IPropertyModel } from '@stainlex/sdk-model';

/**
 * One v1 response struct to write (`V1StructService.renderResponseStruct`): a declared object model's,
 * an inline object's or a method's own (task 636 B3-v1).
 */
export interface IGoV1ResponseStruct {
  /** The struct's Go type name. */
  name: string;
  /** The name its inline types are named under: its own name, or a list item's plural. */
  ownerName: string;
  /** Its doc comment's text, or `null`. */
  description: string | null;
  /** Its properties, in model order. */
  properties: readonly IPropertyModel[];
  /** The unions it is a variant of, whose markers follow it. */
  markerUnionNames: readonly string[];
  /** The model it embeds after its `JSON` field (`shared.ResponseWrapper`), or `null`. */
  embeddedTypeName: string | null;
}
