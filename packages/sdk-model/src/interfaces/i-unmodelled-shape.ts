import type { UnmodelledShapeKind } from '../enums/unmodelled-shape-kind.enum.js';

/**
 * One part of an endpoint the SDK model cannot describe yet.
 */
export interface IUnmodelledShape {
  /** What it is. */
  kind: UnmodelledShapeKind;
  /** The `$ref` it is written as, for the three reference kinds; `null` otherwise. */
  reference: string | null;
}
