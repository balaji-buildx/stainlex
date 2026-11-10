/**
 * What one surface change means for the SDK's existing callers, as a target's compatibility rules
 * judge it (design §3.1.3).
 */
export enum CompatibilityVerdict {
  /** Existing callers may stop compiling or behave differently. */
  breaking = 'breaking',
  /** The change adds to the surface, and every existing call still works. */
  additive = 'additive',
  /** The change is invisible to callers, such as a TypeScript parameter rename. */
  neutral = 'neutral',
}
