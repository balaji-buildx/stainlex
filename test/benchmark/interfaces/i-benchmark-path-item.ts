import type { IBenchmarkOperation } from './i-benchmark-operation.js';

/**
 * One path of the spec, as the config derivation reads it: its operations by HTTP verb.
 */
export interface IBenchmarkPathItem {
  /** The `GET` operation. */
  get?: IBenchmarkOperation;
  /** The `POST` operation. */
  post?: IBenchmarkOperation;
  /** The `PUT` operation. */
  put?: IBenchmarkOperation;
  /** The `PATCH` operation. */
  patch?: IBenchmarkOperation;
  /** The `DELETE` operation. */
  delete?: IBenchmarkOperation;
}
