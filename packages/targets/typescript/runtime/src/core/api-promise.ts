/**
 * The promise every resource method returns. It resolves to the parsed response body.
 *
 * `.asResponse()` and `.withResponse()`, which expose the raw `Response`, are not available yet.
 */
export class APIPromise<T> extends Promise<T> {}
