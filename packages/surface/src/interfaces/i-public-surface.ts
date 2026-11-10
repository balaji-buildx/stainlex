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
   *
   * A declaration that several paths reach (an alias, a re-export, a default export) is a symbol at
   * each of them, but its members are listed once, under one path, so one real change to a member is
   * one change in a diff. That path is the one whose last segment is the declaration's own name, then
   * the one with the fewest segments, then the ordinally first. The own name ranks first so that
   * adding an alias, however short, never moves the members: it is one added symbol. Every reader
   * keeps this rule.
   */
  symbols: ISurfaceSymbol[];
}
