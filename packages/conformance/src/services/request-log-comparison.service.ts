import { isDeepStrictEqual } from 'node:util';

import {
  backoffJitterFloor,
  gapToleranceAboveMs,
  gapToleranceBelowMs,
} from '../constants/gap-tolerance.constant.js';
import { GapKind } from '../enums/gap-kind.enum.js';
import { RequestOrder } from '../enums/request-order.enum.js';
import type { IDriverReport } from '../interfaces/i-driver-report.js';
import type { IExpectedGap } from '../interfaces/i-expected-gap.js';
import type { IExpectedLogs } from '../interfaces/i-expected-logs.js';
import type { IExpectedRequest } from '../interfaces/i-expected-request.js';
import type { IGapMeasurement } from '../interfaces/i-gap-measurement.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IScenarioExpectation } from '../interfaces/i-scenario-expectation.js';
import type { OutcomeComparisonService } from './outcome-comparison.service.js';
import type { RequestBodyComparisonService } from './request-body-comparison.service.js';
import type { ValueMatcherService } from './value-matcher.service.js';

/** The matcher maps of an expected request, in the order they are checked. */
const requestMatcherParts = ['headers', 'query'] as const;
/** One matcher map of an expected request. */
type RequestMatcherPart = (typeof requestMatcherParts)[number];

/**
 * Decides whether a scenario passed: compares what the scripted server recorded and what the driver
 * reported against the scenario's expectation.
 *
 * @remarks
 * Each failure is one sentence naming the index and the field, such as
 * `request 1 header idempotency-key: expected the value of request 0 ('k1'), got 'k2'`. They come in
 * this order, and an empty list means the scenario passed:
 * 1. **Always fail** (D70 layer 5): every driver fault, every refused origin and every unmatched
 *    (599) request.
 * 2. **Origins**, when expected: the exact list, in first-use order. Then **logs**, when expected
 *    (F18 contract 8): each `present` text must be in some line, and each line holding an `absent`
 *    text fails.
 * 3. **Requests.** The count must match; the requests are then compared pairwise in arrival order
 *    as far as both lists reach. Unlike the outcome half, a count mismatch does not stop there: a
 *    short or long retry chain still has headers worth checking (an idempotency key, a retry count)
 *    on the requests that did arrive, and the count failure already says the tail is off. Under
 *    `requestOrder: any` they are instead assigned one to one by augmenting paths, so a valid
 *    assignment is always found when one exists. Method, path and `rawQuery` are
 *    exact; header and query matchers go through the {@link ValueMatcherService}, with `sameAs`
 *    naming a recorded request by arrival index; a `json` body is deep-equal with key order
 *    ignored, `text` is exact and `empty` means zero bytes; `bytes` compares the size, then the
 *    SHA-256 against the byte cycle's; `multipart` compares the part count, then each part in order
 *    (name exact, `filename` and `contentType` through the matcher, `text` exact, `bytes` as above);
 *    an expected `responseEnd` is exact, and a request that recorded none (`null`) fails it.
 * 4. **Gaps**, measured from the server's monotonic stamps of one answer and the next arrival against
 *    the exact D68 bands; a gap an event-loop stall may explain fails as inconclusive.
 * 5. **Outcomes**, through the {@link OutcomeComparisonService}.
 *
 * A later field adds one more step here or in the outcome half, without changing the ones above.
 */
export class RequestLogComparisonService {
  /**
   * @param valueMatcherService - evaluates header and query matchers.
   * @param outcomeComparisonService - compares each call's outcome.
   * @param requestBodyComparisonService - compares each expected body.
   */
  constructor(
    private readonly valueMatcherService: ValueMatcherService,
    private readonly outcomeComparisonService: OutcomeComparisonService,
    private readonly requestBodyComparisonService: RequestBodyComparisonService,
  ) {}

  /**
   * Compares one scenario run against its expectation.
   *
   * @param expectation - what the scenario expects.
   * @param recorded - the server's log, in arrival order.
   * @param report - the driver's report, already validated against `driverReportSchema`.
   * @returns one sentence per failure; `[]` means the scenario passed.
   */
  compare(
    expectation: IScenarioExpectation,
    recorded: readonly IRecordedRequest[],
    report: IDriverReport,
  ): string[] {
    return [
      ...report.faults.map((fault) => `driver fault: ${fault}`),
      ...report.refusedOrigins.map((origin) => `the driver refused origin ${origin}`),
      ...this.compareOrigins(expectation.origins, report.requestedOrigins),
      ...this.compareLogs(expectation.logs, report.logs),
      ...this.listUnmatched(recorded),
      ...this.listUnclosedWebSockets(recorded),
      ...this.compareRequests(expectation, recorded),
      ...(expectation.gaps ?? []).flatMap((gap, gapIndex) =>
        this.compareGap(gap, gapIndex, recorded),
      ),
      ...this.outcomeComparisonService.compare(expectation.outcomes, report.outcomes, recorded),
    ];
  }

  /** The origins the driver saw, as an exact ordered list, when the scenario lists them. */
  private compareOrigins(expected: string[] | undefined, requested: string[]): string[] {
    if (expected === undefined || isDeepStrictEqual(expected, requested)) {
      return [];
    }
    return [`origins: expected ${JSON.stringify(expected)}, got ${JSON.stringify(requested)}`];
  }

  /**
   * The driver's log lines against the expected texts, as substrings: one failure per `present` text
   * no line holds, then one per line that holds an `absent` text, naming the line's index.
   */
  private compareLogs(expected: IExpectedLogs | undefined, lines: readonly string[]): string[] {
    if (expected === undefined) {
      return [];
    }
    const missing = (expected.present ?? []).flatMap((text) =>
      lines.some((line) => line.includes(text)) ? [] : [`logs: no line contains '${text}'`],
    );
    const leaked = (expected.absent ?? []).flatMap((text) =>
      lines.flatMap((line, index) =>
        line.includes(text) ? [`logs: line ${index} contains '${text}'`] : [],
      ),
    );
    return [...missing, ...leaked];
  }

  /** Every request the server answered 599 because no scripted response was left for it. */
  private listUnmatched(recorded: readonly IRecordedRequest[]): string[] {
    return recorded.flatMap((request, index) => {
      const query = request.rawQuery === '' ? '' : `?${request.rawQuery}`;
      return request.isUnmatched
        ? [`request ${index} was unmatched: ${request.method} ${request.path}${query}`]
        : [];
    });
  }

  /**
   * Lists the accepted upgrades with no close code once the log has settled: a handshake `ws` rejected,
   * or a socket that never closed.
   *
   * @param recorded - the requests the server recorded.
   * @returns one failure per such request.
   */
  private listUnclosedWebSockets(recorded: readonly IRecordedRequest[]): string[] {
    return recorded.flatMap((request, index) =>
      request.webSocketMessages !== null && request.closeCode === null
        ? [`request ${index} has no WebSocket close code: the handshake failed, or it never closed`]
        : [],
    );
  }

  /** The count, then each request, by arrival order or one to one. */
  private compareRequests(
    expectation: IScenarioExpectation,
    recorded: readonly IRecordedRequest[],
  ): string[] {
    const { requests } = expectation;
    const failures =
      requests.length === recorded.length
        ? []
        : [`expected ${requests.length} requests, recorded ${recorded.length}`];
    if (expectation.requestOrder === RequestOrder.any) {
      return [...failures, ...this.matchOneToOne(requests, recorded)];
    }
    return [
      ...failures,
      ...requests.flatMap((expected, index) => this.compareRequest(expected, index, recorded)),
    ];
  }

  /**
   * Assigns each expected request a recorded request it fully matches, one to one, by augmenting
   * paths (Kuhn's algorithm), and fails each expected request left without one.
   */
  private matchOneToOne(
    requests: readonly IExpectedRequest[],
    recorded: readonly IRecordedRequest[],
  ): string[] {
    const candidates = requests.map((expected) =>
      recorded.flatMap((_, index) =>
        this.compareRequest(expected, index, recorded).length === 0 ? [index] : [],
      ),
    );
    const ownerByRecorded = new Map<number, number>();
    return requests.flatMap((expected, index) => {
      if (this.assignRequest(index, candidates, ownerByRecorded, new Set<number>())) {
        return [];
      }
      const subject = `expected request ${index} (${expected.method} ${expected.path})`;
      return [`${subject} matched no recorded request one to one`];
    });
  }

  /**
   * Tries to give expected request `index` a recorded request, moving earlier owners along their own
   * alternatives when needed.
   *
   * @returns whether an assignment was found; `ownerByRecorded` holds it.
   */
  private assignRequest(
    index: number,
    candidates: readonly number[][],
    ownerByRecorded: Map<number, number>,
    visited: Set<number>,
  ): boolean {
    for (const recordedIndex of candidates[index] ?? []) {
      if (visited.has(recordedIndex)) {
        continue;
      }
      visited.add(recordedIndex);
      const owner = ownerByRecorded.get(recordedIndex);
      if (owner === undefined || this.assignRequest(owner, candidates, ownerByRecorded, visited)) {
        ownerByRecorded.set(recordedIndex, index);
        return true;
      }
    }
    return false;
  }

  /** One expected request against recorded request `index`; nothing when that request is missing. */
  private compareRequest(
    expected: IExpectedRequest,
    index: number,
    recorded: readonly IRecordedRequest[],
  ): string[] {
    const request = recorded[index];
    if (request === undefined) {
      return [];
    }
    const label = `request ${index}`;
    return [
      ...this.compareText(`${label} method`, expected.method, request.method),
      ...this.compareText(`${label} path`, expected.path, request.path),
      ...(expected.rawQuery === undefined
        ? []
        : this.compareText(`${label} rawQuery`, expected.rawQuery, request.rawQuery)),
      ...this.compareMatchers(label, expected, index, recorded),
      ...(expected.body === undefined
        ? []
        : this.requestBodyComparisonService.compareBody(`${label} body`, expected.body, request)),
      ...(expected.responseEnd === undefined
        ? []
        : this.compareText(
            `${label} responseEnd`,
            expected.responseEnd,
            request.responseEnd ?? 'null',
          )),
      ...this.compareWebSocketMessages(label, expected, request),
    ];
  }

  /**
   * Compares the client's messages on an accepted WebSocket exactly, when they are expected.
   *
   * @param label - `request <index>`.
   * @param expected - the expected request.
   * @param request - the recorded request; `webSocketMessages` is `null` when it was not upgraded.
   * @returns one failure, or none.
   */
  private compareWebSocketMessages(
    label: string,
    expected: IExpectedRequest,
    request: IRecordedRequest,
  ): string[] {
    if (
      expected.webSocketMessages === undefined ||
      isDeepStrictEqual(expected.webSocketMessages, request.webSocketMessages)
    ) {
      return [];
    }
    const subject = `${label} webSocketMessages`;
    const got = JSON.stringify(request.webSocketMessages);
    return [`${subject}: expected ${JSON.stringify(expected.webSocketMessages)}, got ${got}`];
  }

  /** The header and query matchers of one expected request, with `sameAs` read from the log. */
  private compareMatchers(
    label: string,
    expected: IExpectedRequest,
    index: number,
    recorded: readonly IRecordedRequest[],
  ): string[] {
    return requestMatcherParts.flatMap((part) =>
      Object.entries(expected[part] ?? {}).flatMap(([name, matcher]) => {
        const sameAsRequest = matcher.sameAs === undefined ? undefined : recorded[matcher.sameAs];
        const mismatch = this.valueMatcherService.describeMismatch(
          matcher,
          this.readValues(part, recorded[index], name),
          this.readValues(part, sameAsRequest, name),
        );
        const subject = `${label} ${part === 'headers' ? 'header' : 'query'} ${name}`;
        return mismatch === null ? [] : [`${subject}: ${mismatch}`];
      }),
    );
  }

  /** A header's or a query parameter's value list, by matcher part. */
  private readValues(
    part: RequestMatcherPart,
    request: IRecordedRequest | undefined,
    name: string,
  ): string[] {
    return part === 'headers'
      ? this.valueMatcherService.readHeaderValues(request?.headers, name)
      : this.valueMatcherService.readQueryValues(request?.rawQuery, name);
  }

  /** An exact text field. */
  private compareText(subject: string, expected: string, recorded: string): string[] {
    return expected === recorded ? [] : [`${subject}: expected '${expected}', got '${recorded}'`];
  }

  /**
   * Whether an event-loop stall may explain a gap that failed its band: the gap is over the upper
   * edge, and the later request's head may have arrived early enough to be inside it. Such a gap is
   * inconclusive, never a pass; the scenario run service re-runs the scenario on it.
   *
   * @param expectation - what the scenario expects; only its gaps are read.
   * @param recorded - the server's log, in arrival order.
   * @returns true when at least one gap is stall-inconclusive.
   */
  isStallInconclusive(
    expectation: IScenarioExpectation,
    recorded: readonly IRecordedRequest[],
  ): boolean {
    return (expectation.gaps ?? []).some((gap) => {
      const measurement = this.measureGap(gap, recorded);
      return measurement !== null && this.isStallCovered(measurement);
    });
  }

  /**
   * One measured gap against its exact D68 band, `[backoffJitterFloor·baseMs −
   * gapToleranceBelowMs, baseMs + gapToleranceAboveMs]` for `backoff` and `[baseMs −
   * gapToleranceBelowMs, baseMs + gapToleranceAboveMs]` for `directed`, both inclusive.
   *
   * @remarks
   * The gap runs from the server's answer to `from` (`respondedAtMs`), since a client cannot start
   * waiting before it has the answer, to the arrival stamp of `to` (`receivedAtMs`). A gap passes only
   * inside the exact band; the stamp lateness never widens it. A gap over the upper edge whose
   * arrival window (`earliestReceivedAtMs` to `receivedAtMs`) reaches back inside the band fails as
   * inconclusive, naming the stall. Nothing when either request is missing, since the count failure
   * already says so; a `from` request that was never answered (`hang`, or an upgrade) has nothing to
   * measure from and fails.
   */
  private compareGap(
    gap: IExpectedGap,
    gapIndex: number,
    recorded: readonly IRecordedRequest[],
  ): string[] {
    if (recorded[gap.from] === undefined || recorded[gap.to] === undefined) {
      return [];
    }
    const subject = `gap ${gapIndex} (request ${gap.from} to ${gap.to}, ${gap.kind} ${gap.baseMs} ms)`;
    const measurement = this.measureGap(gap, recorded);
    if (measurement === null) {
      return [
        `${subject}: request ${gap.from} was never answered, so there is nothing to measure from`,
      ];
    }
    const { measuredMs, stampLatenessMs, lowerMs, upperMs } = measurement;
    if (measuredMs >= lowerMs && measuredMs <= upperMs) {
      return [];
    }
    const band = `expected ${lowerMs} to ${upperMs} ms, got ${Number(measuredMs.toFixed(1))} ms`;
    if (this.isStallCovered(measurement)) {
      const stallMs = Number(stampLatenessMs.toFixed(1));
      return [
        `${subject}: inconclusive: an event-loop stall of ${stallMs} ms covered the retry's arrival (${band})`,
      ];
    }
    return [`${subject}: ${band}`];
  }

  /**
   * Measures one gap and its band.
   *
   * @returns the measurement, or `null` when a request is missing or `from` was never answered.
   */
  private measureGap(
    gap: IExpectedGap,
    recorded: readonly IRecordedRequest[],
  ): IGapMeasurement | null {
    const from = recorded[gap.from];
    const to = recorded[gap.to];
    if (from === undefined || from.respondedAtMs === null || to === undefined) {
      return null;
    }
    const floor = gap.kind === GapKind.backoff ? backoffJitterFloor : 1;
    return {
      measuredMs: to.receivedAtMs - from.respondedAtMs,
      stampLatenessMs: to.receivedAtMs - to.earliestReceivedAtMs,
      lowerMs: floor * gap.baseMs - gapToleranceBelowMs,
      upperMs: gap.baseMs + gapToleranceAboveMs,
    };
  }

  /** Whether a gap over its upper edge may have arrived inside the band, by its stamp lateness. */
  private isStallCovered(measurement: IGapMeasurement): boolean {
    const { measuredMs, stampLatenessMs, upperMs } = measurement;
    return measuredMs > upperMs && measuredMs - stampLatenessMs <= upperMs;
  }
}
