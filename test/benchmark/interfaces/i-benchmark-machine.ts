/**
 * The machine a benchmark ran on, because its numbers mean nothing without it.
 */
export interface IBenchmarkMachine {
  /** The operating system and its release. */
  os: string;
  /** The first CPU's model name. */
  cpu: string;
  /** The Node version that ran the CLI. */
  node: string;
}
