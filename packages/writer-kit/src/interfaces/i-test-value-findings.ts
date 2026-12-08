import type { IUnwritableShape } from './i-unwritable-shape.js';

/**
 * Where `TestValueDeriverService` records the shapes it cannot give a value, instead of throwing, when the
 * finder runs the same render the writer runs.
 */
export interface ITestValueFindings {
  /** The shapes recorded so far, shared by every context of one run. */
  shapes: IUnwritableShape[];
  /** What the value being derived is for, for a finding's description: a parameter, or a model. */
  subject: string;
  /** The spec node that locates a finding, or `null`. */
  specPointer: string | null;
}
