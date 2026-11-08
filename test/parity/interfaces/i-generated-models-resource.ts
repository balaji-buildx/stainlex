import type { IGeneratedRequestOptions } from './i-generated-request-options.js';
import type { IGeneratedResponsePromise } from './i-generated-response-promise.js';
import type { IModelListQuery } from './i-model-list-query.js';
import type { IModelRetrieveParams } from './i-model-retrieve-params.js';

/**
 * The generated SDK's `models` resource, as M0 writes it.
 */
export interface IGeneratedModelsResource {
  /** `GET /v1/models/{model_id}`, its header parameters in `params` as the real SDK takes them. */
  retrieve(
    modelId: string,
    params?: IModelRetrieveParams | null,
    options?: IGeneratedRequestOptions,
  ): IGeneratedResponsePromise;
  /** `GET /v1/models`. */
  list(query?: IModelListQuery | null, options?: IGeneratedRequestOptions): Promise<unknown>;
}
