import { PrimitiveKind, type TypeReference, TypeReferenceKind } from '@stainlex/sdk-model';

/**
 * The Python annotation of each primitive the skeleton writes as a field: the scalars
 * (`wiki/03-stainless-reference/python-output-observed-v1.md`, topic 5).
 */
export const pythonTypeByPrimitive: ReadonlyMap<PrimitiveKind, string> = new Map([
  [PrimitiveKind.string, 'str'],
  [PrimitiveKind.integer, 'int'],
  [PrimitiveKind.number, 'float'],
  [PrimitiveKind.boolean, 'bool'],
]);

/**
 * Finds the Python annotation of a type the skeleton writes: a scalar that is not nullable.
 *
 * @param type - a field's or parameter's type.
 * @returns the annotation, such as `str`, or `null` when the skeleton does not write the type.
 */
export function findScalarAnnotation(type: TypeReference): string | null {
  if (type.kind !== TypeReferenceKind.primitive || type.isNullable) {
    return null;
  }
  return pythonTypeByPrimitive.get(type.primitive) ?? null;
}
