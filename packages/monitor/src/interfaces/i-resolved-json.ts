import type { JsonValue } from '@stainlex/config';

/** A JSON value after every string in it was resolved. */
export interface IResolvedJson {
  /** The value with each string value resolved; object keys are left as written. */
  value: JsonValue;
  /** Names that no source held, in order of first appearance; `env.NAME` for an environment read. */
  unresolvedNames: readonly string[];
}
