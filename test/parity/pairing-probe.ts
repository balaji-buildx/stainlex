import type { IPairingProbeOutcome } from './interfaces/i-pairing-probe-outcome.js';
import type { IPairingSurface } from './interfaces/i-pairing-surface.js';
import type { IParityFixture } from './interfaces/i-parity-fixture.js';

/** One method line of `api.md`: the resource path after `client.`, then the linked method name. */
const apiMdMethodLine =
  /^- <code title="[^"]*">client\.([^<]*?)\.<a href="[^"]*">([^<]+)<\/a>\(/gmu;

/**
 * Reads the surface the pairing probe compares from an `api.md`: one `resource.method` entry per method
 * line, so the endpoint count is the number of those lines.
 *
 * @param apiMd - the text of `api.md`, in the Python or Go layout (both write `client.<resource>.<method>(`
 *   in a `<code title="<verb> <path>">` span).
 * @returns the surface, with the entries in file order.
 */
export function readPairingSurface(apiMd: string): IPairingSurface {
  const resourceMethods = [...apiMd.matchAll(apiMdMethodLine)].map(
    ([, resource, method]) => `${resource ?? ''}.${method ?? ''}`,
  );
  return { endpointCount: resourceMethods.length, resourceMethods };
}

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
  if (stainlex.endpointCount === 0 || r0.endpointCount === 0) {
    reasons.push(
      `an api.md lists no endpoints (stainlex ${String(stainlex.endpointCount)}, R0 ${String(r0.endpointCount)}), so nothing was compared`,
    );
  }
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
      stainlexEndpointCount: stainlex.endpointCount,
      r0EndpointCount: r0.endpointCount,
      paired: false,
      demotionReason: reasons.join('; '),
      checksToRun: [],
    };
  }
  return {
    fixtureId: fixture.id,
    stainlexEndpointCount: stainlex.endpointCount,
    r0EndpointCount: r0.endpointCount,
    paired: true,
    demotionReason: null,
    checksToRun: fixture.checks,
  };
}

/**
 * Runs the pairing probe on a tier C row's two `api.md` texts (M7 design section 3.4).
 *
 * @param fixture - the tier C row probed.
 * @param stainlexApiMd - the text of the `api.md` the writer wrote.
 * @param r0ApiMd - the text of the baseline's (R0's) `api.md`.
 * @returns the probe's outcome, whose `checksToRun` is empty when the row is demoted.
 */
export function probeApiMdPairing(
  fixture: IParityFixture,
  stainlexApiMd: string,
  r0ApiMd: string,
): IPairingProbeOutcome {
  return probePairing(fixture, readPairingSurface(stainlexApiMd), readPairingSurface(r0ApiMd));
}
