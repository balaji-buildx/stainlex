import type { IPostmanCollection } from './i-postman-collection.js';

/**
 * The collection shaped like the SDK, with the counts `postman generate` prints (F49 design §3.3).
 *
 * @remarks
 * Stand-in for task 1405: the controller keeps 1405's version at merge.
 */
export interface IPostmanAssembly {
  /** The collection: folders per resource, requests named by method path. */
  collection: IPostmanCollection;
  /** How many requests it holds. */
  requestCount: number;
  /** How many folders it holds. */
  folderCount: number;
  /** How many converter endpoints no SDK method configures; counted, not written. */
  endpointsNotInSdk: number;
}
