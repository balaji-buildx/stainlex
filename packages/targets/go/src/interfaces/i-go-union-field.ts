/**
 * One field of a flattened v2 response union: a property of one or more of its variants, written
 * once (A:message.go:5377-5431@80df704).
 */
export interface IGoUnionField {
  /** The property's wire name, for example `cited_text`. */
  wireName: string;
  /** Its Go field name, for example `CitedText`. */
  goName: string;
  /** Its Go type: the variants' one type, or `string` for the discriminator. */
  goType: string;
  /** The variants that declare it, in variant order. */
  variantNames: readonly string[];
  /** Whether it is the union's discriminator, documented with every variant's value. */
  isDiscriminator: boolean;
}
