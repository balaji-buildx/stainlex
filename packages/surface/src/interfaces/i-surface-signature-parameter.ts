import type { ISurfaceType } from './i-surface-type.js';

/** One parameter of a public call or construct signature. */
export interface ISurfaceSignatureParameter {
  /**
   * The parameter's name; a destructured parameter, which has none, reads `arg` and its position
   * (`arg0`).
   */
  name: string;
  /** Whether a caller may leave it out: a question token or a default value. */
  isOptional: boolean;
  /** Whether it is a rest parameter (`...flags`). */
  isRest: boolean;
  /** Its type. */
  type: ISurfaceType;
}
