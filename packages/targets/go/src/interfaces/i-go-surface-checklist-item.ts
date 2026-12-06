import type { IGoSurfacePinnedLine } from './i-go-surface-pinned-line.js';

/**
 * One item of the F23 structural checklist on one pinned Go SDK, with the lines that show it
 * (test support, M5b task 469).
 */
export interface IGoSurfaceChecklistItem {
  /** The item's name, as the test titles carry it. */
  readonly item: string;
  /** The pinned lines that show the item, each cited as `path:line@sha`. */
  readonly lines: readonly IGoSurfacePinnedLine[];
}
