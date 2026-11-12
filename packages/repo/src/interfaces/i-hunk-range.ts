/**
 * The lines a hunk covers on the older side of a zero-context diff.
 */
export interface IHunkRange {
  /** The first line (for an insertion, the line it comes after), counted from 1. */
  readonly start: number;
  /** How many older-side lines the hunk removes or replaces; `0` for a pure insertion. */
  readonly lines: number;
}
