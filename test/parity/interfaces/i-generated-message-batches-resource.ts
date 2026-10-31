/**
 * The generated SDK's `messages.batches` resource, expected once nested resources land (M1, F6).
 */
export interface IGeneratedMessageBatchesResource {
  /** `GET /v1/messages/batches/{message_batch_id}`. */
  retrieve(messageBatchId: string): Promise<unknown>;
}
