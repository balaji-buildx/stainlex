import type { StreamFormat } from '../enums/stream-format.enum.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * How a streaming method streams (F14): from its `streaming` block, or, for a JSON Lines success
 * response without one, from that response (MB-1).
 */
export interface IMethodStreamingModel {
  /** The block's `type`, else the streamed response media type's (`jsonl`), else `sse`. */
  format: StreamFormat;
  /**
   * The request parameter that switches streaming on (`param_discriminator`), for example
   * `stream`; `null` when the method always streams, and for a JSON Lines response without a block.
   */
  paramDiscriminator: string | null;
  /**
   * The base name of the split params types, `<base>NonStreaming` and `<base>Streaming`: the block's
   * `params_type_name` as written (UNCONFIRMED: whether Stainless re-cases it), else the method's
   * params type name. `null` when neither exists, as for a JSON Lines response without a block.
   */
  paramsBaseName: string | null;
  /**
   * The type of each event: the declared model `stream_event_model` names, else the schema of the
   * success response's streamed media type, else of the response's chosen media type; `unknown`
   * when there is no schema.
   */
  eventType: TypeReference;
  /**
   * The targets that get no streaming for the method, from the block's `skip`, in the config
   * reference's language order, `node` read as `typescript`.
   */
  excludedTargets: readonly string[];
}
