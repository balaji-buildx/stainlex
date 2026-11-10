/**
 * What one public member of a class, an interface or an object type alias is.
 *
 * @remarks
 * A get accessor is a `property`, because a caller reads it as one.
 */
export enum SurfaceMemberKind {
  property = 'property',
  method = 'method',
  constructor = 'constructor',
  /** An index signature (`[key: string]: T`), named by its key type in brackets (`[string]`). */
  indexSignature = 'indexSignature',
  /** The call signatures of a callable interface, named `()`. */
  callSignature = 'callSignature',
  /** The construct signatures of a constructable interface, named `new()`. */
  constructSignature = 'constructSignature',
  /** A member of an enum (`Color.Red`), whose type text is its constant value (`"red"`, `0`). */
  enumMember = 'enumMember',
}
