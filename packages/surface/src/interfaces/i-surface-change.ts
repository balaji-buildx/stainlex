import type { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import type { ISurfaceSymbol } from './i-surface-symbol.js';

/**
 * One difference between a base and a head public surface (design §3.1.3), before a target's
 * compatibility rules judge it.
 */
export interface ISurfaceChange {
  /** What happened to the symbol. */
  kind: SurfaceChangeKind;
  /** The symbol's path: its head path, or its base path when it was `removed`. */
  path: string;
  /**
   * For a `renamed` change, the path the symbol had in the base surface; for an `ownerMoved` one, the
   * owner path the members were listed under in the base; otherwise `null`.
   */
  renamedFrom: string | null;
  /**
   * The symbol as the base surface has it, or `null` when it was `added`. For `ownerMoved`, the
   * base's owner symbol, or `null` when it is no symbol.
   */
  base: ISurfaceSymbol | null;
  /**
   * The symbol as the head surface has it, or `null` when it was `removed`. For `ownerMoved`, the
   * head's owner symbol, or `null` when it is no symbol.
   */
  head: ISurfaceSymbol | null;
}
