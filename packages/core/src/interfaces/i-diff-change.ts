import type { CompatibilityVerdict, SurfaceChangeKind } from '@stainlex/surface';

/**
 * One change to a target's public surface, as `stainlex diff` reports it.
 */
export interface IDiffChange {
  /** What happened to the symbol. */
  kind: SurfaceChangeKind;
  /** The symbol's path: its head path, or its base path when it was removed. */
  path: string;
  /** The path a renamed symbol had, or the owner path moved members were listed under; otherwise `null`. */
  renamedFrom: string | null;
  /** What the target's compatibility rules say the change means for existing callers. */
  verdict: CompatibilityVerdict;
}
