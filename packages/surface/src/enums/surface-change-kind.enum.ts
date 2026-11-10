/**
 * What happened to one public symbol between a base and a head surface (design §3.1.3).
 */
export enum SurfaceChangeKind {
  /** The symbol exists only in the head surface. */
  added = 'added',
  /** The symbol exists only in the base surface. */
  removed = 'removed',
  /** The symbol exists at one path on both sides, and its kind, type, flags or parameters differ. */
  changed = 'changed',
  /**
   * A removed and an added symbol under one parent with an identical member set, reported as one
   * change that names both paths (F41 acceptance 1).
   */
  renamed = 'renamed',
}
