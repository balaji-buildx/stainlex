/**
 * One operation of the spec, as the config derivation reads it.
 */
export interface IBenchmarkOperation {
  /** Its identifier, which names its method. */
  operationId: string;
  /** Its tags; the first names its resource. */
  tags: string[];
}
