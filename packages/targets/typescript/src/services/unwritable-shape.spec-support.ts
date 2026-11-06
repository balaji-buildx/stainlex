import type { IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

/**
 * Finds the first shape of one kind among those a writer lists, for the specs that check what an
 * unwritable shape says.
 *
 * @param shapes - the shapes `findUnwritableShapes` returned.
 * @param kind - the kind to find.
 * @returns the shape.
 * @throws Error naming every kind found when none is of that kind.
 */
export function requireShape(
  shapes: readonly IUnwritableShape[],
  kind: UnwritableShapeKind,
): IUnwritableShape {
  const shape = shapes.find((candidate) => candidate.kind === kind);
  if (shape === undefined) {
    throw new Error(`no ${kind} shape among ${shapes.map((found) => found.kind).join(', ')}`);
  }
  return shape;
}
