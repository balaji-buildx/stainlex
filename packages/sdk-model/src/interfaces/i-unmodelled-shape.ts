import type { UnmodelledShapeKind } from '../enums/unmodelled-shape-kind.enum.js';

/**
 * One part of an endpoint the SDK model cannot describe yet.
 */
export interface IUnmodelledShape {
  /** What it is. */
  kind: UnmodelledShapeKind;
  /** The JSON pointer of the spec node it is, which locates the finding about it. */
  specPointer: string;
}
