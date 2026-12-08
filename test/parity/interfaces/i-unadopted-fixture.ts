/**
 * An adoption fixture task 641 could not adopt and regenerate, with why and who owns it.
 */
export interface IUnadoptedFixture {
  /** The fixture matrix row's id. */
  fixtureId: string;
  /** Why it is not adopted and regenerated, with the evidence. */
  reason: string;
  /** Who closes it: a task, a phase or a decision. */
  owner: string;
}
