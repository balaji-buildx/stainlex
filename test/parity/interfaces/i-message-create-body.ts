import type { IMessageParam } from './i-message-param.js';

/**
 * The body of `messages.create` and `messages.countTokens` the cases send.
 */
export interface IMessageCreateBody {
  /** The model. */
  model: string;
  /** The output limit. `countTokens` takes none. */
  max_tokens?: number;
  /** The conversation. */
  messages: IMessageParam[];
  /** Whether to stream the answer as server-sent events; `messages.create` only (F14). */
  stream?: boolean;
}
