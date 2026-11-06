/**
 * What an SDK method returned, boxed. Unconfirmed name.
 *
 * @remarks
 * Building the arguments is asynchronous (`toFile`), so starting a call is too. An `async` function
 * that returned the SDK's `APIPromise` itself would flatten it into its result, losing `withResponse`
 * and a stream's async iterator, so the value travels in a box.
 */
export interface IMethodInvocation {
  /** The method's return value, not awaited. */
  returned: unknown;
}
