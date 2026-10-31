/**
 * Why a transform could not apply: the failure cases the Stainless transforms reference lists, as
 * `Transform/Failed` names them (F5).
 */
export enum TransformFailureKind {
  /** A JSONPath matched no node, or could not be evaluated at all. */
  noMatch = 'noMatch',
  /** `append` would add an object property that already exists; `merge` overwrites instead. */
  propertyExists = 'propertyExists',
  /** The matched node, or the value written into it, does not have the type the command needs. */
  notObject = 'notObject',
  /** A destination is an array index that does not exist yet; `append` adds array items. */
  cannotCreateIndex = 'cannotCreateIndex',
  /** The entry targets `$`, the document root, which no command may replace or remove. */
  rootNotUpdatable = 'rootNotUpdatable',
  /** The `from` of `copy` or `move`, or the `to` of `move`, matched more than one node. */
  notSingleMatch = 'notSingleMatch',
}
