import type { ISkippableTargetConfig } from './i-skippable-target-config.js';

/**
 * The `targets.python` section of `stainless.yml`: the key edition resolution reads, and `skip`.
 */
export interface IPythonTargetConfig extends ISkippableTargetConfig {
  /** The Python target edition, `python.<YYYY-MM-DD>`. */
  readonly edition?: string;
}
