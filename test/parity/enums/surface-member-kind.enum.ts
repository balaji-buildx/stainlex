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
}
