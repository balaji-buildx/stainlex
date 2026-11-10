/**
 * How a public-surface difference is classed (M3 design §3.1; phase 1 plan §6: "each classified as a
 * fix, a config input, or a phase 2 item").
 */
export enum SurfaceDifferenceClass {
  /** Stainlex writes it wrongly; a later M3 task (223) fixes it. */
  fix = 'fix',
  /** Only an input the derived config lacks (the real Stainless config) could remove it. */
  configInput = 'configInput',
  /** It belongs to work phase 1 does not own, such as hand-written custom code (F37). */
  phase2 = 'phase2',
}
