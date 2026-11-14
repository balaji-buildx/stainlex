import type { IPairingProbeOutcome } from './interfaces/i-pairing-probe-outcome.js';
import type { IPairingSurface } from './interfaces/i-pairing-surface.js';
import type { IParityFixture } from './interfaces/i-parity-fixture.js';

/**
 * Lists the entries of one method set that the other lacks.
 *
 * @param from - the method set read from.
 * @param other - the method set compared against.
 * @returns the distinct entries of `from` not in `other`, sorted.
 */
function entriesMissingFrom(from: readonly string[], other: readonly string[]): string[] {
  const known = new Set(other);
  return [...new Set(from)].filter((entry) => !known.has(entry)).sort();
}

/**
 * Describes how stainlex's surface differs from R0's.
 *
 * @param stainlex - the surface stainlex generated.
 * @param r0 - the surface of the release tag at the pin.
 * @returns the reasons, in a fixed order; empty when the surfaces are equal.
 */
function describeMismatch(stainlex: IPairingSurface, r0: IPairingSurface): string[] {
  const reasons: string[] = [];
  if (stainlex.endpointCount !== r0.endpointCount) {
    reasons.push(
      `endpoint count ${String(stainlex.endpointCount)} differs from R0 ${String(r0.endpointCount)}`,
    );
  }
  const missing = entriesMissingFrom(r0.resourceMethods, stainlex.resourceMethods);
  if (missing.length > 0) {
    reasons.push(`missing from stainlex: ${missing.join(', ')}`);
  }
  const extra = entriesMissingFrom(stainlex.resourceMethods, r0.resourceMethods);
  if (extra.length > 0) {
    reasons.push(`extra in stainlex: ${extra.join(', ')}`);
  }
  return reasons;
}

/**
 * The tier C pairing probe (M7 design §3.4): before any verdict, stainlex's endpoint count and its `api.md`
 * resource and method set must equal R0's, or the fixture is demoted with its reason and no check runs, so
 * selection never depends on the outcome.
 *
 * @param fixture - the tier C row probed.
 * @param stainlex - the surface of the SDK stainlex generated.
 * @param r0 - the surface of the release tag at the pin (R0).
 * @returns the outcome, with the checks that may run: the row's own when paired, none when demoted.
 */
export function probePairing(
  fixture: IParityFixture,
  stainlex: IPairingSurface,
  r0: IPairingSurface,
): IPairingProbeOutcome {
  const reasons = describeMismatch(stainlex, r0);
  if (reasons.length > 0) {
    return {
      fixtureId: fixture.id,
      paired: false,
      demotionReason: reasons.join('; '),
      checksToRun: [],
    };
  }
  return { fixtureId: fixture.id, paired: true, demotionReason: null, checksToRun: fixture.checks };
}
