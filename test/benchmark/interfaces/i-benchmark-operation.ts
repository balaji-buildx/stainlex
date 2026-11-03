import type { BenchmarkJsonValue } from './i-benchmark-json.js';

/**
 * One operation of the spec, as the config derivation reads it.
 */
export interface IBenchmarkOperation {
  /** Its identifier, which names its method. */
  operationId: string;
  /** Its tags; the first names its resource. */
  tags: string[];
  /** Its own parameters, kept raw: only their `$ref`s are read. */
  parameters?: BenchmarkJsonValue;
  /** Its request body, kept raw: only its `$ref`s are read. */
  requestBody?: BenchmarkJsonValue;
  /** Its responses, kept raw: only their `$ref`s are read. */
  responses?: BenchmarkJsonValue;
}
