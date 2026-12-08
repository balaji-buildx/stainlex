import {
  boundaryWireValue,
  multipartBoundaryPattern,
  presenceOnlyWireHeaders,
  presentWireValue,
  uuidPattern,
  userAgentVersionPattern,
  uuidWireValue,
} from '../constants/wire-recording.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import type { IParityDifference } from '../interfaces/i-parity-difference.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IWireComparisonRequest } from '../interfaces/i-wire-comparison-request.js';

/**
 * Writes a request's line: its method, path and query.
 *
 * @param recorded - the request.
 * @returns for example `POST /v1/messages?beta=true`.
 */
function toRequestLine(recorded: IRecordedRequest): string {
  const query = recorded.query === '' ? '' : `?${recorded.query}`;
  return `${recorded.method} ${recorded.path}${query}`;
}

/**
 * Groups requests by their line, keeping arrival order inside each group.
 *
 * @param requests - the recording.
 * @returns the requests of each line.
 */
function groupByRequestLine(
  requests: readonly IRecordedRequest[],
): Map<string, IRecordedRequest[]> {
  const groups = new Map<string, IRecordedRequest[]>();
  for (const recorded of requests) {
    const line = toRequestLine(recorded);
    groups.set(line, [...(groups.get(line) ?? []), recorded]);
  }
  return groups;
}

/**
 * Writes a header value for a difference's detail.
 *
 * @param value - the value, or `undefined` when the header was not sent.
 * @returns the value in backticks, or `absent`.
 */
function describeValue(value: string | undefined): string {
  return value === undefined ? 'absent' : `\`${value}\``;
}

/**
 * Applies §5's normalisation to one header's value.
 *
 * @param name - the header, lower case.
 * @param value - its value.
 * @param idempotencyHeader - the idempotency header, or `null` for none.
 * @returns the value, with a presence-only value, the user agent's version, an idempotency UUID or a
 *   multipart boundary token replaced.
 */
function normaliseHeader(name: string, value: string, idempotencyHeader: string | null): string {
  if (presenceOnlyWireHeaders.includes(name)) {
    return presentWireValue;
  }
  if (name === 'user-agent') {
    return value.replace(userAgentVersionPattern, presentWireValue);
  }
  if (name === 'content-type') {
    return value.replace(
      multipartBoundaryPattern,
      (_parameter, prefix: string, quote: string) =>
        `${prefix}${quote}${boundaryWireValue}${quote}`,
    );
  }
  return name === idempotencyHeader ? value.replace(uuidPattern, uuidWireValue) : value;
}

/**
 * Check 3 of output parity (§5): compares the wire recordings of one baseline's tests run against
 * the baseline SDK and against the new SDK, request by request and header by header.
 *
 * @remarks
 * - Normalisation is exactly §5's, as amended on 2026-11-28: the `X-Stainless-Package-Version` and
 *   runtime-version values and the user agent's version are compared by presence, the UUIDs in the
 *   idempotency header by format, and the multipart boundary token not at all. Nothing else is
 *   masked.
 * - An empty baseline recording is one difference: a stainlex rule, generalising the TS parity
 *   run's `expectRealRequests`, not a §5 one.
 * - Requests are paired by line (method, path and query), the nth of a line in one recording with
 *   the nth in the other, so a changed header is one difference and never shifts every later pair.
 * - Pure: it reads only the two recordings.
 */
export class WireComparisonService {
  /**
   * Compares two recordings.
   *
   * @param request - the two recordings and the idempotency header.
   * @returns one difference per unpaired request, per paired request whose body differs, and per
   *   header that differs on a pair, in baseline order then the new SDK's extra requests; one
   *   difference alone when the baseline sent nothing, since an empty recording proves nothing.
   */
  compare(request: IWireComparisonRequest): IParityDifference[] {
    if (request.baseline.length === 0) {
      return [
        {
          check: ParityCheckKind.wire,
          subject: 'the baseline recording',
          detail: "the baseline's tests sent no request, so the recordings prove nothing",
        },
      ];
    }
    const normalise = (recorded: IRecordedRequest): IRecordedRequest =>
      this.normalise(recorded, request.idempotencyHeader);
    const baselineGroups = groupByRequestLine(request.baseline.map(normalise));
    const headGroups = groupByRequestLine(request.head.map(normalise));
    const headOnlyLines = [...headGroups.keys()].filter((line) => !baselineGroups.has(line));
    return [...baselineGroups.keys(), ...headOnlyLines].flatMap((line) =>
      this.compareLine(line, baselineGroups.get(line) ?? [], headGroups.get(line) ?? []),
    );
  }

  /**
   * Compares the requests of one line, the nth from one SDK with the nth from the other.
   *
   * @param line - the request line.
   * @param baselineRequests - the baseline SDK's requests of that line, in arrival order.
   * @param headRequests - the new SDK's requests of that line, in arrival order.
   * @returns the differences of every pair, then one per request only one SDK sent.
   */
  private compareLine(
    line: string,
    baselineRequests: readonly IRecordedRequest[],
    headRequests: readonly IRecordedRequest[],
  ): IParityDifference[] {
    const count = Math.max(baselineRequests.length, headRequests.length);
    return Array.from({ length: count }, (_, index) => {
      const subject = this.toSubject(line, index, count);
      const baselineRequest = baselineRequests[index];
      const headRequest = headRequests[index];
      if (baselineRequest === undefined) {
        return [this.toUnpaired(subject, 'the new SDK', 'the baseline SDK')];
      }
      if (headRequest === undefined) {
        return [this.toUnpaired(subject, 'the baseline SDK', 'the new SDK')];
      }
      return this.comparePair(subject, baselineRequest, headRequest);
    }).flat();
  }

  /**
   * Applies §5's normalisation to one request: its headers, and the multipart boundary in each
   * `--` boundary line of a body recorded as text. A parsed multipart body holds no boundary.
   *
   * @param recorded - the request as recorded.
   * @param idempotencyHeader - the idempotency header, or `null` for none.
   * @returns the request with each presence-only value, the user agent's version, each idempotency
   *   UUID and the multipart boundary token replaced.
   */
  private normalise(
    recorded: IRecordedRequest,
    idempotencyHeader: string | null,
  ): IRecordedRequest {
    const boundary = multipartBoundaryPattern.exec(recorded.headers['content-type'] ?? '')?.[3];
    const headers = Object.fromEntries(
      Object.entries(recorded.headers).map(([name, value]): [string, string] => [
        name,
        normaliseHeader(name, value, idempotencyHeader),
      ]),
    );
    const body =
      boundary !== undefined && typeof recorded.body === 'string'
        ? recorded.body.replaceAll(`--${boundary}`, `--${boundaryWireValue}`)
        : recorded.body;
    return { ...recorded, headers, body };
  }

  /**
   * Compares the body and every header of two paired requests.
   *
   * @param subject - the pair's subject.
   * @param baseline - the baseline SDK's request.
   * @param head - the new SDK's request.
   * @returns one difference for the body and one per header that differs, headers by name.
   */
  private comparePair(
    subject: string,
    baseline: IRecordedRequest,
    head: IRecordedRequest,
  ): IParityDifference[] {
    const differences: IParityDifference[] = [];
    const baselineBody = JSON.stringify(baseline.body);
    const headBody = JSON.stringify(head.body);
    if (baselineBody !== headBody) {
      differences.push({
        check: ParityCheckKind.wire,
        subject,
        detail: `the body is ${baselineBody} from the baseline SDK and ${headBody} from the new SDK`,
      });
    }
    const names = [...new Set([...Object.keys(baseline.headers), ...Object.keys(head.headers)])];
    for (const name of names.sort()) {
      const baselineValue = baseline.headers[name];
      const headValue = head.headers[name];
      if (baselineValue !== headValue) {
        differences.push({
          check: ParityCheckKind.wire,
          subject,
          detail: `the ${name} header is ${describeValue(baselineValue)} from the baseline SDK and ${describeValue(headValue)} from the new SDK`,
        });
      }
    }
    return differences;
  }

  /**
   * Names a request for a difference: its line, and its place among requests of that line when
   * there is more than one.
   *
   * @param line - the request line.
   * @param index - its place among requests of that line, from 0.
   * @param count - how many requests of that line the recording holds.
   * @returns the subject.
   */
  private toSubject(line: string, index: number, count: number): string {
    return count === 1 ? line : `${line} (request ${String(index + 1)} of ${String(count)})`;
  }

  /**
   * Builds the difference of a request only one SDK sent.
   *
   * @param subject - the request's subject.
   * @param sender - the SDK that sent it.
   * @param other - the SDK that did not.
   * @returns the difference.
   */
  private toUnpaired(subject: string, sender: string, other: string): IParityDifference {
    return {
      check: ParityCheckKind.wire,
      subject,
      detail: `${sender} sent this request and ${other} did not`,
    };
  }
}
