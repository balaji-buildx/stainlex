import type { ISurfaceSymbol } from './i-surface-symbol.js';

/**
 * One side's symbols that a diff found on that side only, indexed for rename pairing: the removed
 * symbols of the base surface, or the added symbols of the head surface.
 */
export interface IRenameCandidates {
  /** The candidates, in ordinal path order. */
  symbols: ISurfaceSymbol[];
  /** Each candidate's pairing key: its parent path and its shape, by path. */
  keyByPath: Map<string, string>;
  /** The candidates that share each pairing key, in ordinal path order. */
  symbolsByKey: Map<string, ISurfaceSymbol[]>;
  /** Every symbol of the side's whole surface below each owner path (`X.…` or `X#…`). */
  descendantsByOwner: Map<string, ISurfaceSymbol[]>;
  /** The paths a rename already covers: a paired symbol and its descendants. */
  absorbedPaths: Set<string>;
}
