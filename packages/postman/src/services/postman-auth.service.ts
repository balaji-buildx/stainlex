import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { ISdkModel } from '@stainlex/sdk-model';

import type { IPostmanAuthVariable } from '../interfaces/i-postman-auth-variable.js';
import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';

/**
 * Sets the collection's auth and each request's exception (F49 design 2 §4.1–§4.2).
 *
 * @remarks
 * Stand-in for task 1407 (signatures only): the controller keeps 1407's version at merge.
 */
export class PostmanAuthService {
  /**
   * Sets the auth on the assembled collection.
   *
   * @param _collection - the assembled collection; changed in place.
   * @param _model - the SDK model.
   * @param _collector - collects `Postman/AuthVariableUnbound`.
   * @returns the credential variables, in client option order.
   */
  applyAuth(
    _collection: IPostmanCollection,
    _model: ISdkModel,
    _collector: DiagnosticCollector,
  ): IPostmanAuthVariable[] {
    throw new Error('PostmanAuthService is a stand-in for task 1407.');
  }
}
