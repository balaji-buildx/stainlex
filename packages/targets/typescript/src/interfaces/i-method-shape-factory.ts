import type { IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

/**
 * Describes one shape of a method the TypeScript writer cannot write yet, with the method named.
 *
 * @remarks
 * Built once per method by `ResourceMethodService.listMethodShapes`, so each lister names its
 * subject and locates its finding the same way: `kind` and `reason` describe it as
 * `method <owner>.<name>: <reason>`, at `specPointer`, else at the method's operation.
 */
export type MethodShapeFactory = (
  kind: UnwritableShapeKind,
  reason: string,
  specPointer?: string,
) => IUnwritableShape;
