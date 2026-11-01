/**
 * The promise every resource method returns. It resolves to the parsed response body.
 *
 * `.asResponse()` and `.withResponse()`, which expose the raw `Response`, are not available yet.
 */
export class APIPromise<T> extends Promise<T> {
  /**
   * A promise of the value `transform` makes from this one's result, such as the property a method
   * unwraps from a response envelope.
   */
  _thenUnwrap<U>(transform: (data: T) => U): APIPromise<U> {
    return new APIPromise<U>((resolve, reject) => {
      this.then(transform).then(resolve, reject);
    });
  }
}
