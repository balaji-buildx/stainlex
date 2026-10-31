/**
 * Which of the seven type reference shapes a `TypeReference` is, so a target writer can switch on it
 * exhaustively.
 */
export enum TypeReferenceKind {
  /** A scalar: `IPrimitiveTypeReference`. */
  primitive = 'primitive',
  /** A declared model, by name: `IModelTypeReference`. */
  model = 'model',
  /** A list of one element type: `IArrayTypeReference`. */
  array = 'array',
  /** An inline object with its own properties: `IObjectTypeReference`. */
  object = 'object',
  /** A scalar limited to listed members: `IEnumTypeReference`. */
  enum = 'enum',
  /** One of several types (`oneOf`, `anyOf`): `IUnionTypeReference`. */
  union = 'union',
  /** Exactly one value: `IConstantTypeReference`. */
  constant = 'constant',
}
