import { expect } from 'vitest';

import { WireAspect } from './enums/wire-aspect.enum.js';
import type { IRecordedPart } from './interfaces/i-recorded-part.js';
import type { IRecordedRequest } from './interfaces/i-recorded-request.js';
import type { ISdkRunOutcome } from './interfaces/i-sdk-run-outcome.js';

/** The media type of a multipart form body, whose parts are compared rather than its bytes. */
const multipartFormMediaType = 'multipart/form-data';

/**
 * Reads a recorded body as the request aspect compares it: a `multipart/form-data` body as its
 * parsed parts, never its bytes, because each SDK picks its own boundary (F15, task 69).
 *
 * @param body - the body's bytes.
 * @param contentType - the request's `content-type`, with its boundary.
 * @returns the parts, in field-name order; parts of one name keep the order they were sent in.
 *   The name order is the comparison's, because the generated runtime appends parts in body key
 *   order where the reference SDK appends them as their uploads finish (task 68).
 */
export async function readMultipartParts(
  body: Buffer,
  contentType: string,
): Promise<IRecordedPart[]> {
  const form = await new Response(new Uint8Array(body), {
    headers: { 'content-type': contentType },
  }).formData();
  const parts = await Promise.all(
    [...form.entries()].map(async ([name, value]): Promise<IRecordedPart> =>
      typeof value === 'string'
        ? { name, fileName: null, type: null, text: value }
        : { name, fileName: value.name, type: value.type, text: await value.text() },
    ),
  );
  return parts.sort((left, right) => left.name.localeCompare(right.name));
}

/**
 * Says whether a request's body is a multipart form, by its `content-type`.
 *
 * @param contentType - the request's `content-type`, or `undefined` for none.
 * @returns `true` for `multipart/form-data`, whatever its parameters.
 */
export function isMultipartForm(contentType: string | undefined): contentType is string {
  return contentType?.toLowerCase().startsWith(multipartFormMediaType) === true;
}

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
    expect(pickHeaders(generated.requests, ['user-agent']), 'user-agent').toEqual(
      pickHeaders(real.requests, ['user-agent']),
    );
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
