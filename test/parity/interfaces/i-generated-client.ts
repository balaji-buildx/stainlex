import type { IGeneratedBetaResource } from './i-generated-beta-resource.js';
import type { IGeneratedMessagesResource } from './i-generated-messages-resource.js';
import type { IGeneratedModelsResource } from './i-generated-models-resource.js';

/**
 * The generated SDK's client, as far as the cases use it.
 *
 * @remarks
 * Typed by hand, because the generated SDK is loaded at run time from the build's output. Resources
 * a later milestone adds are optional, so a case due then fails with a clear message today.
 */
export interface IGeneratedClient {
  /** The `models` resource. */
  models: IGeneratedModelsResource;
  /** The `messages` resource, from M1. */
  messages?: IGeneratedMessagesResource;
  /** The `beta` resource, from M2b. */
  beta?: IGeneratedBetaResource;
}
