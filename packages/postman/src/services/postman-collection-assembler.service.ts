import type { ISdkModel } from '@stainlex/sdk-model';

import type { IPostmanAssembly } from '../interfaces/i-postman-assembly.js';
import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanRequestPairingResult } from '../interfaces/i-postman-request-pairing.js';

/**
 * Builds the folders and requests in SDK order (F49 design §3.3).
 *
 * @remarks
 * Stand-in for task 1405 (signatures only): the controller keeps 1405's version at merge.
 */
export class PostmanCollectionAssemblerService {
  /**
   * Shapes the converter's collection like the SDK.
   *
   * @param _converted - the converter's collection.
   * @param _pairings - the requests paired with their methods, and the requests left over.
   * @param _model - the SDK model.
   * @returns the collection and its counts.
   */
  assemble(
    _converted: IPostmanCollection,
    _pairings: IPostmanRequestPairingResult,
    _model: ISdkModel,
  ): IPostmanAssembly {
    throw new Error('PostmanCollectionAssemblerService is a stand-in for task 1405.');
  }
}
