/**
 * The `targets.python` section of `stainless.yml`: only the key edition resolution reads.
 */
export interface IPythonTargetConfig {
  /** The Python target edition, `python.<YYYY-MM-DD>`. */
  readonly edition?: string;
}
