import type { FixtureCheck } from '../enums/fixture-check.enum.js';

/** The result of the tier C pairing probe for one fixture, decided before any check runs. */
export interface IPairingProbeOutcome {
  /** The probed fixture. */
  fixtureId: string;
  /** The endpoints stainlex's `api.md` lists. */
  stainlexEndpointCount: number;
  /** The endpoints R0's `api.md` lists. */
  r0EndpointCount: number;
  /** `true` when stainlex's surface equals R0's. */
  paired: boolean;
  /** Why the fixture was demoted, or `null` when it was not. */
  demotionReason: string | null;
  /** The checks that may run: the fixture's own when paired, none when demoted. */
  checksToRun: FixtureCheck[];
}
