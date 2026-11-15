import type { ISurfacePinnedLine } from './i-surface-pinned-line.js';

/**
 * One item of the F22 structural checklist for one pinned SDK (test support, M5 task 428), such as
 * "with_options", with the pinned lines that show it.
 */
export interface ISurfaceChecklistItem {
  /** The item, as F22 acceptance 2 names it. */
  readonly item: string;
  /** The pinned lines that show the item; each must also appear in a written SDK. */
  readonly lines: readonly ISurfacePinnedLine[];
}
