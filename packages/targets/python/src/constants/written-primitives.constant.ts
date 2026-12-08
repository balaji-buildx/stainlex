import { PrimitiveKind, type TypeReference, TypeReferenceKind } from '@stainlex/sdk-model';

import type { IPythonAnnotation } from '../interfaces/i-python-annotation.js';
import { pythonImports } from './python-imports.constant.js';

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

/**
 * Writes `Literal[...]` of the values, each as a Python literal: `True`/`False` for a boolean, a
 * quoted string, or a number as it is (an enum or a constant, `PythonAnnotationService`).
 *
 * @param values - the literal values, in order.
 * @returns the annotation and its `Literal` import.
 */
export function toLiteralAnnotation(
  values: ReadonlyArray<string | number | boolean>,
): IPythonAnnotation {
  const literals = values.map((value) => {
    if (typeof value === 'boolean') {
      return value ? 'True' : 'False';
    }
    return typeof value === 'string' ? JSON.stringify(value) : String(value);
  });
  return { text: `Literal[${literals.join(', ')}]`, imports: [pythonImports.literal] };
}
