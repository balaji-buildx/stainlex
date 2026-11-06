/**
 * The JSON kind an extension's value must have, as far as F8 can check without acting on it.
 *
 * @remarks
 * Only extensions whose owner has no diagnostic code of its own for a malformed value have a shape
 * here; the owner raises its own code for the rest.
 */
export enum ExtensionShape {
  /** `true` or `false`. */
  boolean = 'boolean',
  /** A string. */
  string = 'string',
  /** The value `true` and nothing else. */
  trueLiteral = 'trueLiteral',
  /** A mapping. */
  object = 'object',
  /** A sequence. */
  array = 'array',
  /** A mapping, or a sequence of them. */
  objectOrArray = 'objectOrArray',
  /** A sequence of strings, such as a language list. */
  stringArray = 'stringArray',
  /** A non-empty string, or `false`: a name, or none (`x-stainless-param`). */
  nameOrFalse = 'nameOrFalse',
}
