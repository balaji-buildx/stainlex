/**
 * A method's call parts: the overloads before it, its return type and the returned expression, as
 * `ResourceMethodService` writes a plain call and `StreamingMethodService` a streaming one (F14).
 */
export interface IMethodCall {
  /** The overload signatures before the implementation, each ending in `;`; none unless dual-mode. */
  overloads: string[];
  /** The implementation's return type. */
  returnType: string;
  /** The returned expression. */
  call: string;
}
