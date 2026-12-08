import type { IPythonAnnotation } from './i-python-annotation.js';

/**
 * The stream of a method a param switches to streaming
 * (`A resources/completions.py:48,154,260,366@40155da`).
 */
export interface IResourceStreamParts {
  /** The discriminator's Python name, such as `stream`. */
  discriminator: string;
  /** The declared model each event is read as, such as `MessageEvent`, and its import. */
  event: IPythonAnnotation;
  /** The params type sent when the discriminator is true, such as `MessageCreateParamsStreaming`. */
  streamingParamsTypeName: string;
  /** The params type sent otherwise, such as `MessageCreateParamsNonStreaming`. */
  nonStreamingParamsTypeName: string;
}
