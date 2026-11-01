import type { ITransformContext } from './i-transform-context.js';

/**
 * What the spec loader is asked to load, and the transforms it applies before validation.
 */
export interface ISpecLoadRequest extends ITransformContext {
  /** The root spec files, in the order the user named them. */
  specPaths: readonly string[];
  /** Whether remote `http(s)` references may be fetched, over HTTPS only (D35). */
  allowRemoteRefs: boolean;
  /**
   * The caller's sink: every local file the load tries to read is appended, `/`-separated, before
   * it is read (a file reached twice appears twice), a missing `$ref` target included and a remote
   * document never. It is kept when the
   * load returns `null` or stops on a Fatal, so `lint --watch` can watch the file that broke it.
   */
  readPaths: string[];
}
