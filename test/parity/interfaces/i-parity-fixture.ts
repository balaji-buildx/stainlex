import type { FixtureCheck } from '../enums/fixture-check.enum.js';
import type { FixtureLanguage } from '../enums/fixture-language.enum.js';
import type { FixtureRegeneration } from '../enums/fixture-regeneration.enum.js';
import type { FixtureTier } from '../enums/fixture-tier.enum.js';

/**
 * One row of the M7 fixture matrix (M7 design appendix §A, as updated by task 600).
 *
 * @remarks
 * A row is committed before any verdict, so it records what a fixture is allowed to show, never what it
 * showed. Nothing here is invented: every row names its `source`, and an unobserved fact is said to be
 * UNCONFIRMED in `note`.
 */
export interface IParityFixture {
  /** The fixture's name, the directory below `test/reference/` where one exists. */
  id: string;
  /** The SDK's language. */
  language: FixtureLanguage;
  /** Language detail from the appendix: the surface or toolchain, such as `Go v2` or `Python, Rye`. */
  surface: string;
  /** The pinned release or commit. */
  pin: string;
  /** The pairing tier. */
  tier: FixtureTier;
  /**
   * The checks that run once the pairing holds. For a tier C row they run only after the pairing probe
   * passes; check 3 is never among them (D103 item 1).
   */
  checks: FixtureCheck[];
  /**
   * The checks the fixture counts on toward the M4 success metric. Empty when it counts toward none.
   * Tier B counts on check 1 only.
   */
  countedChecks: FixtureCheck[];
  /** `derived config` on every tier B row, otherwise `null`. */
  label: string | null;
  /** Whether `stainlex adopt` runs on the fixture. */
  adopt: boolean;
  /** Where the 10 regenerations come from. */
  regenerations: FixtureRegeneration;
  /** What else the source says about the row, including anything UNCONFIRMED. */
  note: string;
  /** The page and section the row is read from. */
  source: string;
}
