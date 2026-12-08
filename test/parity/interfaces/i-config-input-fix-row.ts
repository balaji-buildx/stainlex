/**
 * A config-input rule that matches rows on a real-config pin, recorded as a fix row (M7 task 640): the
 * real config gives what the rule says only a real config could, so the difference is stainlex's.
 */
export interface IConfigInputFixRow {
  /** The TypeScript tier A fixture's matrix `id`. */
  fixtureId: string;
  /** The rule's id in `anthropic-0.85.0/surface-classification.ts`. */
  ruleId: string;
  /** The matched rows, each `<aspect> <symbol>`, sorted. */
  rows: readonly string[];
  /** What the row really is, and what the evidence is. */
  cause: string;
  /** Who owns it: the fix round that clears it. */
  owner: string;
}
