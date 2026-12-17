import type { IOutputFile } from '@stainlex/writer-kit';

import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanCollectionFilesInput } from '../interfaces/i-postman-collection-files-input.js';

/**
 * Derives every ID from a stable key and serialises the files (F49 design §3.5).
 *
 * @remarks
 * Stand-in for task 1406 (signatures only): the controller keeps 1406's version at merge.
 */
export class PostmanIdentityService {
  /**
   * Sets every ID from its stable key.
   *
   * @param _collection - the collection; changed in place.
   */
  applyStableIds(_collection: IPostmanCollection): void {
    throw new Error('PostmanIdentityService is a stand-in for task 1406.');
  }

  /**
   * Serialises the collection and its environments.
   *
   * @param _input - the collection and the environments.
   * @returns the collection file first, then one file per environment.
   */
  toCollectionFiles(_input: IPostmanCollectionFilesInput): IOutputFile[] {
    throw new Error('PostmanIdentityService is a stand-in for task 1406.');
  }
}
