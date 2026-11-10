import type { ISurfaceSignature } from './i-surface-signature.js';

/**
 * One public method reachable from the default-exported client through public instance properties
 * that hold a class instance: a resource method.
 */
export interface ISurfaceResourceMethod {
  /** The property path and the method name, dot-joined (`messages.batches.create`). */
  path: string;
  /** The method's signatures, in declaration order. */
  signatures: ISurfaceSignature[];
}
