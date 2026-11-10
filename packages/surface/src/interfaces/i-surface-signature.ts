import type { ISurfaceSignatureParameter } from './i-surface-signature-parameter.js';
import type { ISurfaceType } from './i-surface-type.js';

/** One public call or construct signature. Overloads are separate signatures, in declaration order. */
export interface ISurfaceSignature {
  /** The parameters, in order. */
  parameters: ISurfaceSignatureParameter[];
  /** The return type; a constructor's is the class's instance type. */
  returnType: ISurfaceType;
}
