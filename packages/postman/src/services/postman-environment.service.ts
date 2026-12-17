import type { ISdkModel } from '@stainlex/sdk-model';

import type { IPostmanAuthVariable } from '../interfaces/i-postman-auth-variable.js';
import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanEnvironment } from '../interfaces/i-postman-environment.js';

/**
 * Builds one environment per SDK environment (F49 design 2 §4.3).
 *
 * @remarks
 * Stand-in for task 1407 (signatures only): the controller keeps 1407's version at merge.
 */
export class PostmanEnvironmentService {
  /**
   * Lists the environments written beside the collection.
   *
   * @param _collection - the collection, whose server variables the environments carry.
   * @param _model - the SDK model.
   * @param _authVariables - the credential variables, written empty and secret.
   * @returns the environments, in model order.
   */
  listEnvironments(
    _collection: IPostmanCollection,
    _model: ISdkModel,
    _authVariables: readonly IPostmanAuthVariable[],
  ): IPostmanEnvironment[] {
    throw new Error('PostmanEnvironmentService is a stand-in for task 1407.');
  }
}
