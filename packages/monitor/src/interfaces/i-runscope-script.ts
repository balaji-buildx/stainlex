/**
 * The object form of one entry of a Runscope step's `scripts` or `before_scripts` (raw 10 section 1.4, the example
 * gist). A real export writes the script text itself instead; both are read.
 */
export interface IRunscopeScript {
  /** The script text. */
  value: string;
}
