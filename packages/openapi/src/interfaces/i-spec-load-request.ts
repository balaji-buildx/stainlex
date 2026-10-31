import type { ITransformContext } from './i-transform-context.js';

/**
 * What the spec loader is asked to load, and the transforms it applies before validation.
 */
export interface ISpecLoadRequest extends ITransformContext {
  /** The root spec files, in the order the user named them. */
  specPaths: readonly string[];
  /** Whether remote `http(s)` references may be fetched, over HTTPS only (D35). */
  allowRemoteRefs: boolean;
}
