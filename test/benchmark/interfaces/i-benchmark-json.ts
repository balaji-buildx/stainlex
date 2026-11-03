/**
 * Any value plain JSON can hold, as the parsed benchmark spec gives it.
 */
export type BenchmarkJsonValue =
  string | number | boolean | null | readonly BenchmarkJsonValue[] | IBenchmarkJsonObject;

/**
 * A JSON object: string keys, each holding a {@link BenchmarkJsonValue}.
 */
export interface IBenchmarkJsonObject {
  readonly [key: string]: BenchmarkJsonValue;
}
