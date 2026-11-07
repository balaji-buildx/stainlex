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

/**
 * Gives the signal a call is started with. It is called once the call's file arguments are open, just
 * before the method runs, so an `abortAfterMs` timer started in it never counts the time spent reading
 * a file. Unconfirmed name.
 */
export type AbortSignalStarter = () => AbortSignal;
