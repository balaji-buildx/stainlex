import type { ITransformArgsConfig } from './i-transform-args-config.js';

/**
 * One entry of `openapi.transforms`: an edit to the spec, applied in memory before validation (F5).
 *
 * @remarks
 * Every key is optional in the type, because the schema accepts any shape a real config writes.
 * An entry without `command` is `Transform/MissingCommand`; a command outside the six Stainless
 * documents is `Config/NotYetHonoured`. Both are decided by the transform stage, not the schema.
 */
export interface ITransformConfig {
  /** `update`, `append`, `merge`, `remove`, `copy` or `move`. */
  readonly command?: string;
  /** Why the transform exists; quoted back in every finding about it. */
  readonly reason?: string;
  /** The command's arguments. */
  readonly args?: ITransformArgsConfig;
}
