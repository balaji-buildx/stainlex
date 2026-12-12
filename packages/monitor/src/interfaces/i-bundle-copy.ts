/**
 * One file or directory `monitor bundle` copies into the bundle as it is (F48, M16 appendix §B.1): the runtime, and
 * for the Lambda layer the Deno binary, its cache and the Runscope shim.
 */
export interface IBundleCopy {
  /** What is copied: a file, or a directory copied whole. */
  source: string;
  /** Where it goes, `/`-separated and relative to the output directory. */
  path: string;
}
