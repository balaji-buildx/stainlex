import type { IHeaderEntryModel } from '@stainlex/sdk-model';

/**
 * What a method is written for besides itself: the resource class (or the client class) that holds
 * it. Unconfirmed name.
 */
export interface IMethodOwner {
  /** The dotted resource path, or `client` for a `$client` method, for error messages. */
  path: string;
  /**
   * How the method reaches the client's HTTP helpers: `this._client` in a resource class, `this` in
   * the client class itself.
   */
  clientReference: string;
  /**
   * The headers every request of the resource sends, its ancestors' included (F10, M2a task 27);
   * empty for a `$client` method.
   */
  defaultHeaders: readonly IHeaderEntryModel[];
}
