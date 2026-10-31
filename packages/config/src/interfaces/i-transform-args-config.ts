import type { JsonValue } from './i-json-value.js';
import type { IMatchesSchemaTargetConfig } from './i-matches-schema-target-config.js';

/**
 * The arguments of one transform, keyed as Stainless spells them (F5).
 *
 * @remarks
 * Which keys a command reads is fixed by the transforms reference: `target` and `value` for
 * `update`, `append` and `merge`, plus `template` for `update`; `target` and `keys` for `remove`;
 * `from` and `to` for `copy` and `move`.
 */
export interface ITransformArgsConfig {
  /** A JSONPath-Plus expression, or a list of expressions and schema matches. */
  readonly target?: string | ReadonlyArray<string | IMatchesSchemaTargetConfig>;
  /** The value written, appended or merged. Deep-cloned at every node it is written to. */
  readonly value?: JsonValue;
  /** `update` only: substitute each target's current string for `{{value}}` in `value`. */
  readonly template?: boolean;
  /** `remove` only: delete just these keys of each matched object. */
  readonly keys?: readonly string[];
  /** `copy` and `move`: the JSONPath of the one source node. */
  readonly from?: string;
  /** `copy` and `move`: the destination, or for `copy` a list of destinations. */
  readonly to?: string | readonly string[];
}
