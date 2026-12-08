import type { IGoOptionsConfig } from './i-go-options-config.js';
import type { ISkippableTargetConfig } from './i-skippable-target-config.js';

/**
 * The `targets.go` section of `stainless.yml` (F23).
 */
export interface IGoTargetConfig extends ISkippableTargetConfig {
  /** The name of the root package. */
  readonly package_name?: string;
  /**
   * The module path. The Go docs show it but the config reference does not define it
   * (UNCONFIRMED).
   */
  readonly module_path?: string;
  /** The Go target edition, `go.<YYYY-MM-DD>`. Absent means the oldest (F3). */
  readonly edition?: string;
  /** The Go options. */
  readonly options?: IGoOptionsConfig;
}
