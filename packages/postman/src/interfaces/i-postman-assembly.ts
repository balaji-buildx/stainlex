import type { IPostmanCollection } from './i-postman-collection.js';

/** The collection shaped like the SDK, with the counts `generate`'s summary prints (F49 design §3.3). */
export interface IPostmanAssembly {
  /** The collection: one folder per resource with a request, nested, then the client's methods at the root. */
  collection: IPostmanCollection;
  /** The requests written: one per endpoint an SDK method is bound to. */
  requestCount: number;
  /** The folders written, nested ones included. */
  folderCount: number;
  /** The converter's requests bound to no SDK method, dropped from the collection (PC-4). */
  endpointsNotInSdk: number;
}
