import type { ISurfaceSymbol } from './i-surface-symbol.js';

/**
 * A Go surface indexed for the Go compatibility rules, built once per surface however many changes are
 * judged.
 */
export interface IGoSurfaceIndex {
  /** Every symbol by its path. */
  symbolsByPath: ReadonlyMap<string, ISurfaceSymbol>;
  /** The paths of the structs that are request params structs (ON-34): one has a field that is optional or a `param` wrapper. */
  paramsStructPaths: ReadonlySet<string>;
}
