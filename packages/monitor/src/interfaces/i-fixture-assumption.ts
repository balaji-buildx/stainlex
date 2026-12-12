import type { AssumptionStatus } from '../enums/assumption-status.enum.js';

/**
 * One name, shape or shim member a Runscope fixture relies on that the research does not confirm (F48, appendix F.2).
 * `test/fixtures/runscope/fixture-assumptions.json` is an array of these.
 */
export interface IFixtureAssumption {
  /** The assumed item, as `<kind>:<value>`, for example `assertion.comparison:not_equal`. */
  name: string;
  /** The fixture directories under `test/fixtures/runscope/` that use it; empty for a listed but unused item. */
  usedIn: string[];
  /** The section of raw 10 or raw 11 that leaves it open, or that it was inferred from. */
  rawSection: string;
  /** `UNCONFIRMED` until a real export or the vendor reference confirms it. */
  status: AssumptionStatus;
}
