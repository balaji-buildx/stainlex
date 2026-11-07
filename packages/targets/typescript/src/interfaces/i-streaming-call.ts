/** A streaming method's call as `StreamingMethodService` writes it (F14). */
export interface IStreamingCall {
  /** The overload signatures before the implementation, each ending in `;`; none unless dual-mode. */
  overloads: string[];
  /** The implementation's return type. */
  returnType: string;
  /** The returned expression. */
  call: string;
}
