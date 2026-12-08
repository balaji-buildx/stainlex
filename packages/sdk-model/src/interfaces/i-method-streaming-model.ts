import type { StreamFormat } from '../enums/stream-format.enum.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * How a streaming method streams (F14): from its `streaming` block, or, for a JSON Lines success
 * response without one, from that response (MB-1).
 */
export interface IMethodStreamingModel {
  /**
   * Whether a `streaming` block configured the stream: `false` for a JSON Lines success response
   * without one (MB-1), which a writer reads in the reference SDK's plain form, with no handlers;
   * `true` for a block, whose stream goes through the `on_event` handlers (M2-Q41).
   */
  isConfigured: boolean;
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
   * For a dual-mode method, the base and its `Base`, `NonStreaming` and `Streaming` names are
   * claimed together: a clash with another inferred name moves all four to the next free
   * `<base><n>` (`Name/Collision`), and one with a declared model keeps them
   * (`Model/GeneratedNameClash`).
   */
  paramsBaseName: string | null;
  /**
   * The type of each event: the declared model `stream_event_model` names, else the schema of the
   * success response's streamed media type, else of the response's chosen media type; `unknown`
   * when there is no schema.
   */
  eventType: TypeReference;
  /**
   * The name of an event type that is not a declared model, `<Resource><Method>StreamEvent`
   * (UNCONFIRMED: Stainless's name for an inline event schema is not documented), claimed like an
   * inferred response type name, so a writer declares it once and names its nested objects under
   * it. `null` for a declared model, and for `unknown` when there is no schema. An unconfigured
   * `text/event-stream` whose event is a plain `string` (`IMethodModel.unconfiguredEventStream`)
   * takes the inferred response name `<Resource><Method>Response` instead, as hypeman-ts declares
   * `InstanceLogsResponse = string` (`src/resources/instances/instances.ts:790@22f83f9d`).
   */
  eventTypeName: string | null;
  /**
   * The targets that get no streaming for the method, from the block's `skip`, in the config
   * reference's language order, `node` read as `typescript`.
   */
  excludedTargets: readonly string[];
}
