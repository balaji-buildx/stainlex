import type { IPostmanCollection } from './i-postman-collection.js';

/** The body of `PUT /collections/{uid}` and `POST /collections` as the fake Postman API reads it (spec support). */
export interface IFakePostmanCollectionBody {
  /** The collection in the v2.1 format. */
  collection?: IPostmanCollection;
}
