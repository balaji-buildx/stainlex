import type { IBenchmarkJsonObject } from './i-benchmark-json.js';
import type { IBenchmarkPathItem } from './i-benchmark-path-item.js';

/**
 * The benchmark spec, as the config derivation reads it.
 *
 * @remarks
 * Only the top level is checked at run time. Below it the shape is trusted, because the spec is
 * pinned by its SHA-256 and so is known exactly.
 */
export interface IBenchmarkSpec {
  /** Every path. */
  paths: Record<string, IBenchmarkPathItem>;
  /** The reusable parts by kind (`schemas`, `parameters`, `requestBodies`, ...) and then name. */
  components: Record<string, IBenchmarkJsonObject>;
}
