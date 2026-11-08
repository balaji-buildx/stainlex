import { expect } from 'vitest';

import { WireAspect } from './enums/wire-aspect.enum.js';
import type { IRecordedRequest } from './interfaces/i-recorded-request.js';
import type { ISdkRunOutcome } from './interfaces/i-sdk-run-outcome.js';

/** The header the per-request header case adds, compared by value. */
export const perRequestHeaderName = 'x-parity-case';

/** The prefix of Stainless's platform headers. */
const stainlessHeaderPrefix = 'x-stainless-';

/**
 * Platform headers compared by presence only, because their values depend on the machine (os, arch,
 * runtime version) or on the SDK's release version, which no config sets.
 */
const presenceOnlyHeaders: readonly string[] = [
  'x-stainless-os',
  'x-stainless-arch',
  'x-stainless-runtime-version',
  'x-stainless-package-version',
];

/** The credential headers. */
const authHeaders: readonly string[] = ['x-api-key', 'authorization'];

/** The API's own client headers. */
const apiHeaders: readonly string[] = ['anthropic-version', 'anthropic-beta'];

/** What stands in for a presence-only header's value. */
const presentMarker = '<present>';

/**
 * The version at the end of a `user-agent` such as `Anthropic/JS 0.85.0`: the text after `/JS `,
 * which is compared by presence only, as `x-stainless-package-version` is (ruling N4).
 */
const userAgentVersionPattern = /(?<=\/JS )\S+$/;

/** Compares one aspect of what the two SDKs did; throws an assertion error when they differ. */
type AspectComparison = (real: ISdkRunOutcome, generated: ISdkRunOutcome) => void;

/**
 * Picks the named headers of every request.
 *
 * @param requests - the recorded requests.
 * @param names - the headers to pick.
 * @returns per request, each named header's value or `null`.
 */
function pickHeaders(
  requests: readonly IRecordedRequest[],
  names: readonly string[],
): Array<Record<string, string | null>> {
  return requests.map((recorded) =>
    Object.fromEntries(names.map((name) => [name, recorded.headers[name] ?? null])),
  );
}

/**
 * Picks every `X-Stainless-*` header of every request, with presence-only values masked.
 *
 * @param requests - the recorded requests.
 * @returns per request, the platform headers sorted by name.
 */
function pickStainlessHeaders(
  requests: readonly IRecordedRequest[],
): Array<Array<[string, string]>> {
  return requests.map((recorded) =>
    Object.entries(recorded.headers)
      .filter(([name]) => name.startsWith(stainlessHeaderPrefix))
      .map(([name, value]): [string, string] => [
        name,
        presenceOnlyHeaders.includes(name) ? presentMarker : value,
      ])
      .sort(([left], [right]) => left.localeCompare(right)),
  );
}

/**
 * Picks the `user-agent` of every request, with its version masked.
 *
 * @param requests - the recorded requests.
 * @returns per request, the user agent with the version after `/JS ` replaced by the presence
 *   marker, or `null` when none was sent.
 */
function pickUserAgents(requests: readonly IRecordedRequest[]): Array<string | null> {
  return requests.map(
    (recorded) =>
      recorded.headers['user-agent']?.replace(userAgentVersionPattern, presentMarker) ?? null,
  );
}

/**
 * Fails when the real SDK sent nothing, because comparing two empty recordings proves nothing.
 *
 * @param real - the real SDK's outcome.
 */
function expectRealRequests(real: ISdkRunOutcome): void {
  expect(
    real.requests.length,
    'the real SDK sent no request, so there is nothing to compare',
  ).toBeGreaterThan(0);
}

/** One comparison per aspect (parity gate plan §2). */
const aspectComparisons: Readonly<Record<WireAspect, AspectComparison>> = {
  [WireAspect.request]: (real, generated) => {
    expectRealRequests(real);
    const toRequestLine = ({ method, path, query, body }: IRecordedRequest): IRecordedRequest => ({
      method,
      path,
      query,
      body,
      headers: {},
    });
    expect(generated.requests.map(toRequestLine), 'method, path, query or body').toEqual(
      real.requests.map(toRequestLine),
    );
  },
  [WireAspect.attempts]: (real, generated) => {
    expect(generated.requests.length, 'number of attempts').toBe(real.requests.length);
  },
  [WireAspect.error]: (real, generated) => {
    expect(generated.error, 'error class and status').toEqual(real.error);
  },
  [WireAspect.result]: (real, generated) => {
    expect(generated.result, 'parsed result').toEqual(real.result);
  },
  [WireAspect.perRequestHeader]: (real, generated) => {
    expectRealRequests(real);
    expect(pickHeaders(generated.requests, [perRequestHeaderName]), 'per-request header').toEqual(
      pickHeaders(real.requests, [perRequestHeaderName]),
    );
  },
  [WireAspect.stainlessHeaders]: (real, generated) => {
    expectRealRequests(real);
    expect(pickStainlessHeaders(generated.requests), 'X-Stainless-* headers').toEqual(
      pickStainlessHeaders(real.requests),
    );
  },
  [WireAspect.userAgent]: (real, generated) => {
    expectRealRequests(real);
    expect(pickUserAgents(generated.requests), 'user-agent').toEqual(pickUserAgents(real.requests));
  },
  [WireAspect.authHeaders]: (real, generated) => {
    expectRealRequests(real);
    expect(pickHeaders(generated.requests, authHeaders), 'credential headers').toEqual(
      pickHeaders(real.requests, authHeaders),
    );
  },
  [WireAspect.apiHeaders]: (real, generated) => {
    expectRealRequests(real);
    expect(pickHeaders(generated.requests, apiHeaders), 'API client headers').toEqual(
      pickHeaders(real.requests, apiHeaders),
    );
  },
};

/**
 * Compares what the two SDKs did, aspect by aspect.
 *
 * @param aspects - the aspects the case is about; nothing else is compared.
 * @param real - what the real SDK did.
 * @param generated - what the generated SDK did.
 * @throws an assertion error naming the first aspect that differs.
 */
export function compareWireOutcomes(
  aspects: readonly WireAspect[],
  real: ISdkRunOutcome,
  generated: ISdkRunOutcome,
): void {
  for (const aspect of aspects) {
    aspectComparisons[aspect](real, generated);
  }
}
