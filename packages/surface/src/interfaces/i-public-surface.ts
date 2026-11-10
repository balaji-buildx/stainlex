import type { ISurfaceSymbol } from './i-surface-symbol.js';

/**
 * The public surface of one SDK, read from its emitted code by a target's surface reader (design
 * §3.1.1). It is flat: a nested name is a symbol of its own, reached by its path.
 */
export interface IPublicSurface {
  /** The target the SDK is written for, as its reader names it (`typescript`, `python`, `go`). */
  target: string;
  /**
   * Every public symbol, one per path, sorted by ordinal comparison of `path`, so the same SDK gives
   * the same surface on every OS.
   */
  symbols: ISurfaceSymbol[];
}
