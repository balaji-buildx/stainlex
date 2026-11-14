/**
 * One variant of a v2 flattened response union, as its `AsAny` switch and `As` method name it
 * (A:message.go:5458-5489@80df704).
 */
export interface IGoUnionVariant {
  /** The variant's declared object model, for example `CitationCharLocation`. */
  typeName: string;
  /** The discriminator value that selects it, for example `char_location`. */
  discriminatorValue: string;
  /** Its `As` method, named by the value, for example `AsCharLocation`. */
  methodName: string;
}
