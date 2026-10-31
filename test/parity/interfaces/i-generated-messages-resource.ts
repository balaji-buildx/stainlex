import type { IGeneratedMessageBatchesResource } from './i-generated-message-batches-resource.js';
import type { IMessageCreateBody } from './i-message-create-body.js';

/**
 * The generated SDK's `messages` resource, expected from M1. The M0 build does not write it.
 */
export interface IGeneratedMessagesResource {
  /** `POST /v1/messages`. */
  create(body: IMessageCreateBody): Promise<unknown>;
  /** `POST /v1/messages/count_tokens`. */
  countTokens(body: IMessageCreateBody): Promise<unknown>;
  /** The nested `batches` resource, once F6 lands. */
  batches?: IGeneratedMessageBatchesResource;
}
