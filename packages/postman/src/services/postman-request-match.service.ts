import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanMethodEntry } from '../interfaces/i-postman-method-entry.js';
import type { IPostmanRequestPairingResult } from '../interfaces/i-postman-request-pairing.js';

/**
 * Keys converter requests and SDK methods the same way and pairs them (F49 design §3.4).
 *
 * @remarks
 * Stand-in for task 1404 (signatures only): the controller keeps 1404's version at merge.
 */
export class PostmanRequestMatchService {
  /**
   * Pairs each converter request with the kept methods on its endpoint.
   *
   * @param _converted - the converter's collection.
   * @param _entries - the kept methods in walk order.
   * @returns the pairings, the requests and methods left over, and their Warnings.
   */
  pairRequests(
    _converted: IPostmanCollection,
    _entries: readonly IPostmanMethodEntry[],
  ): IPostmanRequestPairingResult {
    throw new Error('PostmanRequestMatchService is a stand-in for task 1404.');
  }
}
