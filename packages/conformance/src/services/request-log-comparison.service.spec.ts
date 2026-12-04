import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { createConformanceModule } from '../conformance.module.js';
import { hashByteCycle } from '../constants/byte-cycle.constant.js';
import { ErrorKind } from '../enums/error-kind.enum.js';
import { GapKind } from '../enums/gap-kind.enum.js';
import { RequestOrder } from '../enums/request-order.enum.js';
import { ResponseEnd } from '../enums/response-end.enum.js';
import type { IDriverCallOutcome } from '../interfaces/i-driver-call-outcome.js';
import type { IDriverError } from '../interfaces/i-driver-error.js';
import type { IDriverReport } from '../interfaces/i-driver-report.js';
import type { IExpectedBody } from '../interfaces/i-expected-body.js';
import type { IExpectedRequest } from '../interfaces/i-expected-request.js';
import type { IRecordedPart } from '../interfaces/i-recorded-part.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IScenarioExpectation } from '../interfaces/i-scenario-expectation.js';
import type { IScenarioOutcome } from '../interfaces/i-scenario-outcome.js';
import type { IValueMatcher } from '../interfaces/i-value-matcher.js';

const { requestLogComparisonService } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  // This spec runs no driver; a scenario run would reject.
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);

/**
 * Builds a recorded request: a matched `GET /a` with no query, body or headers, stamped at 0 ms.
 *
 * @param overrides - the fields that differ.
 * @returns the recorded request.
 */
function recordedRequest(overrides: Partial<IRecordedRequest> = {}): IRecordedRequest {
  return {
    method: 'GET',
    path: '/a',
    rawQuery: '',
    body: '',
    headers: {},
    receivedAtMs: 0,
    earliestReceivedAtMs: 0,
    respondedAtMs: 0,
    connectionIndex: 0,
    isUnmatched: false,
    responseEnd: null,
    chunksWritten: 0,
    webSocketMessages: null,
    closeCode: null,
    bodySize: 0,
    bodySha256: '',
    parts: null,
    ...overrides,
  };
}

/**
 * Builds a recorded file part named `file`: 1000 bytes of the byte cycle, `report.pdf`, `application/pdf`.
 *
 * @param overrides - the fields that differ.
 * @returns the recorded part.
 */
function recordedPart(overrides: Partial<IRecordedPart> = {}): IRecordedPart {
  return {
    name: 'file',
    filename: 'report.pdf',
    contentType: 'application/pdf',
    size: 1000,
    sha256: hashByteCycle(1000),
    text: null,
    ...overrides,
  };
}

/**
 * Builds an expected request matching {@link recordedRequest}'s defaults.
 *
 * @param overrides - the fields that differ.
 * @returns the expected request.
 */
function expectedRequest(overrides: Partial<IExpectedRequest> = {}): IExpectedRequest {
  return { method: 'GET', path: '/a', ...overrides };
}

/**
 * Builds an expectation with no requests and no outcomes.
 *
 * @param overrides - the fields that differ.
 * @returns the expectation.
 */
function expectation(overrides: Partial<IScenarioExpectation> = {}): IScenarioExpectation {
  return { requests: [], outcomes: [], ...overrides };
}

/**
 * Builds a clean driver report: no outcomes, origins, faults or log lines.
 *
 * @param overrides - the fields that differ.
 * @returns the report.
 */
function driverReport(overrides: Partial<IDriverReport> = {}): IDriverReport {
  return {
    outcomes: [],
    requestedOrigins: [],
    refusedOrigins: [],
    faults: [],
    logs: [],
    ...overrides,
  };
}

/**
 * Builds a 404 driver error, `not_found`, with no request id.
 *
 * @param overrides - the fields that differ.
 * @returns the driver error.
 */
function driverError(overrides: Partial<IDriverError> = {}): IDriverError {
  return {
    kind: ErrorKind.status,
    className: 'NotFoundError',
    message: '404 not found',
    status: 404,
    requestID: null,
    errorClass: 'not_found',
    ...overrides,
  };
}

/**
 * Compares one expected request against one recorded request.
 *
 * @param expected - the expected request.
 * @param recorded - the recorded log; its first entry is compared, the rest serve `sameAs`.
 * @returns the failures.
 */
function compareOne(expected: IExpectedRequest, recorded: IRecordedRequest[]): string[] {
  const expectedRequests = recorded.map((_, index) => (index === 0 ? expected : expectedRequest()));
  return requestLogComparisonService.compare(
    expectation({ requests: expectedRequests }),
    recorded,
    driverReport(),
  );
}

/**
 * Compares one call's expected outcome against what the driver reported.
 *
 * @param expected - the expected outcome.
 * @param reported - the reported outcome.
 * @returns the failures.
 */
function compareOutcome(expected: IScenarioOutcome, reported: IDriverCallOutcome): string[] {
  return requestLogComparisonService.compare(
    expectation({ outcomes: [expected] }),
    [],
    driverReport({ outcomes: [reported] }),
  );
}

describe('RequestLogComparisonService', () => {
  it('passes a matching log and a clean report with no failures', () => {
    const failures = compareOne(expectedRequest({ rawQuery: '', body: { empty: true } }), [
      recordedRequest(),
    ]);

    expect(failures).toEqual([]);
  });

  describe('counts and unmatched requests', () => {
    it('fails when fewer requests were recorded than expected', () => {
      const requests = [expectedRequest(), expectedRequest(), expectedRequest()];
      const recorded = [recordedRequest(), recordedRequest()];

      const failures = requestLogComparisonService.compare(
        expectation({ requests }),
        recorded,
        driverReport(),
      );

      expect(failures).toEqual(['expected 3 requests, recorded 2']);
    });

    it('always fails an unmatched request, naming its method and path', () => {
      const requests = [expectedRequest(), expectedRequest(), expectedRequest({ path: '/nope' })];
      const recorded = [
        recordedRequest(),
        recordedRequest(),
        recordedRequest({ path: '/nope', isUnmatched: true }),
      ];

      const failures = requestLogComparisonService.compare(
        expectation({ requests }),
        recorded,
        driverReport(),
      );

      expect(failures).toEqual(['request 2 was unmatched: GET /nope']);
    });

    it('fails the method and path of a recorded request, field by field', () => {
      const failures = compareOne(expectedRequest(), [
        recordedRequest({ method: 'POST', path: '/b' }),
      ]);

      expect(failures).toEqual([
        "request 0 method: expected 'GET', got 'POST'",
        "request 0 path: expected '/a', got '/b'",
      ]);
    });

    it('responseEnd closedByClient against expected finished fails naming request 0', () => {
      const failures = compareOne(expectedRequest({ responseEnd: ResponseEnd.finished }), [
        recordedRequest({ responseEnd: ResponseEnd.closedByClient, chunksWritten: 1 }),
      ]);

      expect(failures).toEqual([
        "request 0 responseEnd: expected 'finished', got 'closedByClient'",
      ]);
    });

    it('an expected responseEnd fails a request that recorded none', () => {
      const failures = compareOne(expectedRequest({ responseEnd: ResponseEnd.finished }), [
        recordedRequest(),
      ]);

      expect(failures).toEqual(["request 0 responseEnd: expected 'finished', got 'null'"]);
    });

    it('webSocketMessages that differ fail naming request 0', () => {
      const failures = compareOne(expectedRequest({ webSocketMessages: [{ type: 'm1' }] }), [
        recordedRequest({ webSocketMessages: [{ type: 'm2' }], closeCode: 1000 }),
      ]);

      expect(failures).toEqual([
        'request 0 webSocketMessages: expected [{"type":"m1"}], got [{"type":"m2"}]',
      ]);
    });

    it('expected webSocketMessages fail a request that was not upgraded (extra)', () => {
      const failures = compareOne(expectedRequest({ webSocketMessages: [] }), [recordedRequest()]);

      expect(failures).toEqual(['request 0 webSocketMessages: expected [], got null']);
    });

    it('equal webSocketMessages pass (extra)', () => {
      const failures = compareOne(expectedRequest({ webSocketMessages: [{ type: 'm1' }] }), [
        recordedRequest({ webSocketMessages: [{ type: 'm1' }], closeCode: 1000 }),
      ]);

      expect(failures).toEqual([]);
    });

    it('an accepted upgrade with no close code fails, as a handshake ws rejected does (review finding 6)', () => {
      const failures = compareOne(expectedRequest(), [recordedRequest({ webSocketMessages: [] })]);

      expect(failures).toEqual([
        'request 0 has no WebSocket close code: the handshake failed, or it never closed',
      ]);
    });
  });

  describe('header matchers', () => {
    const recorded = [
      recordedRequest({ headers: { 'idempotency-key': 'k1' } }),
      recordedRequest({ headers: { 'idempotency-key': 'k2', 'x-trace': 'abc-12' } }),
    ];

    it.each<[string, string, IValueMatcher, string | null]>([
      ['equals passes', 'x-trace', { equals: 'abc-12' }, null],
      ['equals fails', 'x-trace', { equals: 'abc-13' }, "expected 'abc-13', got 'abc-12'"],
      ['present passes', 'x-trace', { present: true }, null],
      ['present fails', 'x-missing', { present: true }, 'expected a value, got no value'],
      ['absent passes', 'x-missing', { absent: true }, null],
      ['absent fails', 'x-trace', { absent: true }, "expected no value, got 'abc-12'"],
      ['pattern passes', 'x-trace', { pattern: '^abc-\\d+$' }, null],
      [
        'pattern fails',
        'x-trace',
        { pattern: '^abc$' },
        "expected a match for /^abc$/, got 'abc-12'",
      ],
      [
        'sameAs fails',
        'idempotency-key',
        { sameAs: 0 },
        "expected the value of request 0 ('k1'), got 'k2'",
      ],
      ['sameAs passes when both lack it', 'x-missing', { sameAs: 0 }, null],
    ])('%s', (_, name, matcher, mismatch) => {
      const requests = [expectedRequest(), expectedRequest({ headers: { [name]: matcher } })];

      const failures = requestLogComparisonService.compare(
        expectation({ requests }),
        recorded,
        driverReport(),
      );

      expect(failures).toEqual(mismatch === null ? [] : [`request 1 header ${name}: ${mismatch}`]);
    });

    it('passes sameAs when the values agree', () => {
      const sameKeys = [
        recordedRequest({ headers: { 'idempotency-key': 'k1' } }),
        recordedRequest({ headers: { 'idempotency-key': 'k1' } }),
      ];
      const requests = [
        expectedRequest(),
        expectedRequest({ headers: { 'idempotency-key': { sameAs: 0 } } }),
      ];

      const failures = requestLogComparisonService.compare(
        expectation({ requests }),
        sameKeys,
        driverReport(),
      );

      expect(failures).toEqual([]);
    });
  });

  describe('query matchers and rawQuery', () => {
    it.each<[string, string, IValueMatcher, string | null]>([
      ['equals passes one value', 'a=1', { equals: '1' }, null],
      ['equals fails two values', 'a=1&a=2', { equals: '1' }, "expected '1', got ['1', '2']"],
      [
        'pattern fails two values',
        'a=1&a=2',
        { pattern: '^\\d$' },
        "expected a match for /^\\d$/, got ['1', '2']",
      ],
      ['present passes two values', 'a=1&a=2', { present: true }, null],
      ['absent fails', 'a=1', { absent: true }, "expected no value, got '1'"],
      ['equals decodes', 'a=x%20y', { equals: 'x y' }, null],
    ])('%s', (_, rawQuery, matcher, mismatch) => {
      const failures = compareOne(expectedRequest({ query: { a: matcher } }), [
        recordedRequest({ rawQuery }),
      ]);

      expect(failures).toEqual(mismatch === null ? [] : [`request 0 query a: ${mismatch}`]);
    });

    it('compares the whole list for sameAs', () => {
      const recorded = [
        recordedRequest({ rawQuery: 'a=1&a=2' }),
        recordedRequest({ rawQuery: 'a=1' }),
      ];
      const requests = [expectedRequest(), expectedRequest({ query: { a: { sameAs: 0 } } })];

      const failures = requestLogComparisonService.compare(
        expectation({ requests }),
        recorded,
        driverReport(),
      );

      expect(failures).toEqual([
        "request 1 query a: expected the value of request 0 (['1', '2']), got '1'",
      ]);
    });

    it.each<[string, string, string, string | null]>([
      ['exact text passes', 'a=1&b=2', 'a=1&b=2', null],
      ['reordered parameters fail', 'a=1&b=2', 'b=2&a=1', "expected 'a=1&b=2', got 'b=2&a=1'"],
      ['encoding is not normalised', 'a=x%20y', 'a=x+y', "expected 'a=x%20y', got 'a=x+y'"],
      ['empty means no query', '', 'a=1', "expected '', got 'a=1'"],
    ])('rawQuery: %s', (_, expectedRawQuery, rawQuery, mismatch) => {
      const failures = compareOne(expectedRequest({ rawQuery: expectedRawQuery }), [
        recordedRequest({ rawQuery }),
      ]);

      expect(failures).toEqual(mismatch === null ? [] : [`request 0 rawQuery: ${mismatch}`]);
    });
  });

  describe('bodies', () => {
    it.each<[string, IExpectedBody, string, string | null]>([
      ['json ignores key order', { json: { a: 1, b: [1, 2] } }, '{"b":[1,2],"a":1}', null],
      [
        'json keeps array order',
        { json: { b: [1, 2] } },
        '{"b":[2,1]}',
        'expected JSON {"b":[1,2]}, got \'{"b":[2,1]}\'',
      ],
      [
        'json fails unparsable text',
        { json: { a: 1 } },
        'a=1',
        'expected JSON {"a":1}, got \'a=1\'',
      ],
      ['text is exact', { text: 'a=1' }, 'a=1', null],
      ['text fails a difference', { text: 'a=1' }, 'a=1 ', "expected 'a=1', got 'a=1 '"],
      ['empty passes zero bytes', { empty: true }, '', null],
      ['empty fails whitespace', { empty: true }, ' ', "expected an empty body, got ' '"],
    ])('%s', (_, body, recordedBody, mismatch) => {
      const failures = compareOne(expectedRequest({ body }), [
        recordedRequest({ body: recordedBody }),
      ]);

      expect(failures).toEqual(mismatch === null ? [] : [`request 0 body: ${mismatch}`]);
    });
  });

  describe('bytes and multipart bodies', () => {
    /** A recorded text part `purpose=assistants`. */
    const textPart = recordedPart({
      name: 'purpose',
      filename: null,
      contentType: null,
      size: 10,
      text: 'assistants',
    });

    it.each<[string, IExpectedBody, Partial<IRecordedRequest>, string[]]>([
      [
        'bytes passes the byte cycle of its size',
        { bytes: { byteCycleSize: 4096 } },
        { bodySize: 4096, bodySha256: hashByteCycle(4096) },
        [],
      ],
      [
        'bytes fails another size',
        { bytes: { byteCycleSize: 4096 } },
        { bodySize: 4095, bodySha256: hashByteCycle(4095) },
        ['request 0 body bytes: expected 4096 bytes, got 4095'],
      ],
      [
        'bytes fails the same size with other content',
        { bytes: { byteCycleSize: 2 } },
        { bodySize: 2, bodySha256: 'ab' },
        [`request 0 body bytes: expected the byte cycle's sha256 ${hashByteCycle(2)}, got ab`],
      ],
      [
        'multipart passes parts one for one, in order',
        {
          multipart: [
            { name: 'purpose', text: 'assistants', filename: { absent: true } },
            {
              name: 'file',
              filename: { equals: 'report.pdf' },
              contentType: { pattern: '^application/' },
              bytes: { byteCycleSize: 1000 },
            },
          ],
        },
        { parts: [textPart, recordedPart()] },
        [],
      ],
      [
        'multipart fails a body that is not multipart',
        { multipart: [{ name: 'file' }] },
        { parts: null },
        ['request 0 body: expected a multipart body, got none'],
      ],
      [
        'multipart fails another part count, and still compares the parts both lists hold',
        { multipart: [{ name: 'file' }, { name: 'extra' }] },
        { parts: [recordedPart({ name: 'other' })] },
        [
          'request 0 body: expected 2 multipart parts, got 1',
          "request 0 body part 0 name: expected 'file', got 'other'",
        ],
      ],
      [
        'multipart fails parts in another order',
        { multipart: [{ name: 'file' }, { name: 'purpose' }] },
        { parts: [textPart, recordedPart()] },
        [
          "request 0 body part 0 name: expected 'file', got 'purpose'",
          "request 0 body part 1 name: expected 'purpose', got 'file'",
        ],
      ],
      [
        'multipart fails a filename and a content type through their matchers',
        {
          multipart: [
            { name: 'file', filename: { equals: 'a.pdf' }, contentType: { equals: 'image/png' } },
          ],
        },
        { parts: [recordedPart()] },
        [
          "request 0 body part 0 filename: expected 'a.pdf', got 'report.pdf'",
          "request 0 body part 0 contentType: expected 'image/png', got 'application/pdf'",
        ],
      ],
      [
        'multipart fails text on a file part, and bytes of another size',
        { multipart: [{ name: 'file', text: 'x', bytes: { byteCycleSize: 1 } }] },
        { parts: [recordedPart()] },
        [
          "request 0 body part 0 text: expected 'x', got a file part",
          'request 0 body part 0 bytes: expected 1 bytes, got 1000',
        ],
      ],
    ])('%s', (_, body, recorded, failures) => {
      expect(compareOne(expectedRequest({ body }), [recordedRequest(recorded)])).toEqual(failures);
    });
  });

  describe('request order', () => {
    const recorded = [recordedRequest({ path: '/b' }), recordedRequest({ path: '/a' })];

    it('matches arrival order by default', () => {
      const requests = [expectedRequest({ path: '/a' }), expectedRequest({ path: '/b' })];

      const failures = requestLogComparisonService.compare(
        expectation({ requests }),
        recorded,
        driverReport(),
      );

      expect(failures).toEqual([
        "request 0 path: expected '/a', got '/b'",
        "request 1 path: expected '/b', got '/a'",
      ]);
    });

    it('matches one to one under requestOrder any', () => {
      const requests = [expectedRequest({ path: '/a' }), expectedRequest({ path: '/b' })];

      const failures = requestLogComparisonService.compare(
        expectation({ requests, requestOrder: RequestOrder.any }),
        recorded,
        driverReport(),
      );

      expect(failures).toEqual([]);
    });

    it('finds the one-to-one assignment a greedy pass would miss', () => {
      const requests = [
        expectedRequest({ path: '/a' }),
        expectedRequest({ path: '/a', headers: { 'x-n': { equals: '1' } } }),
      ];
      const twoOfA = [
        recordedRequest({ headers: { 'x-n': '1' } }),
        recordedRequest({ headers: { 'x-n': '2' } }),
      ];

      const failures = requestLogComparisonService.compare(
        expectation({ requests, requestOrder: RequestOrder.any }),
        twoOfA,
        driverReport(),
      );

      expect(failures).toEqual([]);
    });

    it('fails an expected request that two expectations cannot share', () => {
      const requests = [expectedRequest({ path: '/a' }), expectedRequest({ path: '/a' })];

      const failures = requestLogComparisonService.compare(
        expectation({ requests, requestOrder: RequestOrder.any }),
        recorded,
        driverReport(),
      );

      expect(failures).toEqual([
        'expected request 1 (GET /a) matched no recorded request one to one',
      ]);
    });
  });
});

describe('RequestLogComparisonService gaps', () => {
  /**
   * Compares one gap from an answer at 1000 ms to an arrival `measuredMs` later, stamped up to
   * `stampLatenessMs` late.
   */
  function compareGap(
    kind: GapKind,
    baseMs: number,
    measuredMs: number,
    stampLatenessMs = 0,
  ): string[] {
    const receivedAtMs = 1000 + measuredMs;
    const recorded = [
      recordedRequest({ receivedAtMs: 900, earliestReceivedAtMs: 900, respondedAtMs: 1000 }),
      recordedRequest({ receivedAtMs, earliestReceivedAtMs: receivedAtMs - stampLatenessMs }),
    ];
    return requestLogComparisonService.compare(
      expectation({
        requests: [expectedRequest(), expectedRequest()],
        gaps: [{ from: 0, to: 1, kind, baseMs }],
      }),
      recorded,
      driverReport(),
    );
  }

  /** The failure for a gap outside its band. */
  function gapFailure(
    kind: GapKind,
    baseMs: number,
    measuredMs: number,
    stampLatenessMs = 0,
  ): string {
    const lowerMs = (kind === GapKind.backoff ? 0.75 : 1) * baseMs - 25;
    const upperMs = baseMs + 250;
    return `gap 0 (request 0 to 1, ${kind} ${baseMs} ms): expected ${lowerMs} to ${upperMs} ms, got ${measuredMs} ms (arrival stamped up to ${stampLatenessMs} ms late)`;
  }

  it.each<[GapKind, number, number, boolean]>([
    [GapKind.backoff, 500, 350, true],
    [GapKind.backoff, 500, 750, true],
    [GapKind.backoff, 500, 349, false],
    [GapKind.backoff, 500, 751, false],
    [GapKind.directed, 1000, 975, true],
    [GapKind.directed, 1000, 1250, true],
    [GapKind.directed, 1000, 974, false],
    [GapKind.directed, 1000, 1251, false],
  ])('%s %i: a gap of %i ms passes is %s', (kind, baseMs, measuredMs, isPassed) => {
    expect(compareGap(kind, baseMs, measuredMs)).toEqual(
      isPassed ? [] : [gapFailure(kind, baseMs, measuredMs)],
    );
  });

  it('measures from the answer to the earlier request, not from its arrival', () => {
    const recorded = [
      recordedRequest({ receivedAtMs: 0, earliestReceivedAtMs: 0, respondedAtMs: 600 }),
      recordedRequest({ receivedAtMs: 1600, earliestReceivedAtMs: 1600 }),
    ];

    const failures = requestLogComparisonService.compare(
      expectation({
        requests: [expectedRequest(), expectedRequest()],
        gaps: [{ from: 0, to: 1, kind: GapKind.backoff, baseMs: 1000 }],
      }),
      recorded,
      driverReport(),
    );

    expect(failures).toEqual([]);
  });

  it('credits the upper edge with how late the arrival was stamped (a 1329 ms gap, stamped 632 ms late)', () => {
    expect(compareGap(GapKind.backoff, 1000, 1329, 632)).toEqual([]);
  });

  it('never credits the lower edge: a gap too short fails however late it was stamped', () => {
    expect(compareGap(GapKind.backoff, 1000, 700, 300)).toEqual([
      gapFailure(GapKind.backoff, 1000, 700, 300),
    ]);
  });

  it.each<[string, number, number, number]>([
    ['a doubled delay at U = 0 (1000 ms for base 500)', 500, 1000, 0],
    ['a doubled delay at U = 0 (2000 ms for base 1000)', 1000, 2000, 0],
    ['a doubled delay stamped 400 ms late (2000 ms for base 1000)', 1000, 2000, 400],
    ['a missing jitter floor (half the base, 250 ms for base 500)', 500, 250, 0],
    ['a delay that never doubles (500 ms for base 1000)', 1000, 500, 0],
    ['a delay that never doubles, at full jitter (375 ms for base 1000)', 1000, 375, 0],
  ])('still fails a wrong backoff: %s', (_name, baseMs, measuredMs, stampLatenessMs) => {
    expect(compareGap(GapKind.backoff, baseMs, measuredMs, stampLatenessMs)).toEqual([
      gapFailure(GapKind.backoff, baseMs, measuredMs, stampLatenessMs),
    ]);
  });

  it('fails a gap whose earlier request got no answer to measure from', () => {
    const recorded = [
      recordedRequest({ respondedAtMs: null }),
      recordedRequest({ receivedAtMs: 500, earliestReceivedAtMs: 500 }),
    ];

    const failures = requestLogComparisonService.compare(
      expectation({
        requests: [expectedRequest(), expectedRequest()],
        gaps: [{ from: 0, to: 1, kind: GapKind.backoff, baseMs: 500 }],
      }),
      recorded,
      driverReport(),
    );

    expect(failures).toEqual([
      'gap 0 (request 0 to 1, backoff 500 ms): request 0 was answered with no response to measure from',
    ]);
  });
});

describe('RequestLogComparisonService outcomes, origins and faults', () => {
  describe('outcomes', () => {
    it.each<[string, IScenarioOutcome, IDriverCallOutcome, string[]]>([
      [
        'a deep-equal result passes',
        { result: { id: 'a', tags: [1] } },
        { result: { tags: [1], id: 'a' } },
        [],
      ],
      [
        'a different result fails',
        { result: { id: 'a' } },
        { result: { id: 'b' } },
        ['call 0 result: expected {"id":"a"}, got {"id":"b"}'],
      ],
      [
        'a null result is compared',
        { result: null },
        { result: { id: 'a' } },
        ['call 0 result: expected null, got {"id":"a"}'],
      ],
      [
        'matching kind and status pass',
        { error: { kind: ErrorKind.status, status: 404 } },
        { error: driverError() },
        [],
      ],
      [
        'the class name is never compared',
        { error: { kind: ErrorKind.status } },
        { error: driverError({ className: 'Other' }) },
        [],
      ],
      [
        'a different kind fails',
        { error: { kind: ErrorKind.timeout } },
        { error: driverError({ kind: ErrorKind.connection }) },
        ["call 0 error kind: expected 'timeout', got 'connection'"],
      ],
      [
        'a different status fails',
        { error: { kind: ErrorKind.status, status: 409 } },
        { error: driverError() },
        ['call 0 error status: expected 409, got 404'],
      ],
      [
        'a missing request id fails',
        { error: { kind: ErrorKind.status, requestID: 'req_1' } },
        { error: driverError() },
        ["call 0 error requestID: expected 'req_1', got none"],
      ],
      [
        'a matching error class passes (M2a task 31)',
        { error: { kind: ErrorKind.status, errorClass: 'not_found' } },
        { error: driverError() },
        [],
      ],
      [
        'a different error class fails (M2a task 31)',
        { error: { kind: ErrorKind.status, errorClass: 'conflict' } },
        { error: driverError() },
        ["call 0 error class: expected 'conflict', got 'not_found'"],
      ],
      [
        'an error class expected of an error that reports none fails (M2a task 31)',
        { error: { kind: ErrorKind.connection, errorClass: 'api' } },
        { error: driverError({ kind: ErrorKind.connection, status: null, errorClass: null }) },
        ["call 0 error class: expected 'api', got none"],
      ],
      [
        'no expected error class compares none (M2a task 31)',
        { error: { kind: ErrorKind.status } },
        { error: driverError({ errorClass: 'api' }) },
        [],
      ],
      [
        'a message pattern that matches passes (M2a task 27)',
        { error: { kind: ErrorKind.client, message: { pattern: 'ACME_API_KEY' } } },
        { error: driverError({ kind: ErrorKind.client, message: 'The ACME_API_KEY is missing' }) },
        [],
      ],
      [
        'a different message fails (M2a task 27)',
        { error: { kind: ErrorKind.status, message: { equals: 'gone' } } },
        { error: driverError() },
        ["call 0 error message: expected 'gone', got '404 not found'"],
      ],
      [
        'an expected error that came back as a result fails',
        { error: { kind: ErrorKind.status } },
        { result: { id: 'a' } },
        ['call 0: expected a status error, got the result {"id":"a"}'],
      ],
      [
        'an unexpected error fails',
        { result: { id: 'a' } },
        { error: driverError() },
        ["call 0: expected no error, got a status error ('404 not found')"],
      ],
      [
        'a missing result fails',
        { result: { id: 'a' } },
        {},
        ['call 0 result: expected {"id":"a"}, got no result'],
      ],
    ])('%s', (_, expected, reported, failures) => {
      expect(compareOutcome(expected, reported)).toEqual(failures);
    });

    it('an unknown target is missing, and fails against an expected result', () => {
      expect(compareOutcome({ result: { id: 'a' } }, { missing: true })).toEqual([
        'call 0: expected {"id":"a"}, got a target the SDK does not have',
      ]);
      expect(compareOutcome({ error: { kind: ErrorKind.status } }, { missing: true })).toEqual([
        'call 0: expected a status error, got a target the SDK does not have',
      ]);
    });

    it('expected missing passes', () => {
      expect(compareOutcome({ missing: true }, { missing: true })).toEqual([]);
    });

    it('expected missing fails a target that ran (task 66)', () => {
      expect(compareOutcome({ missing: true }, { result: { id: 'a' } })).toEqual([
        'call 0: expected a target the SDK does not have, got the result {"id":"a"}',
      ]);
      expect(compareOutcome({ missing: true }, { error: driverError() })).toEqual([
        "call 0: expected a target the SDK does not have, got a status error ('404 not found')",
      ]);
    });

    it('fails a missing outcome', () => {
      const failures = requestLogComparisonService.compare(
        expectation({ outcomes: [{ result: 1 }, { result: 2 }] }),
        [],
        driverReport({ outcomes: [{ result: 1 }] }),
      );

      expect(failures).toEqual(['expected 2 outcomes, reported 1']);
    });

    it('compares runs entry by entry', () => {
      const expected = { runs: [{ result: 1 }, { error: { kind: ErrorKind.abort } }] };
      const reported = {
        runs: [{ result: 1 }, { error: driverError({ kind: ErrorKind.timeout }) }],
      };

      expect(compareOutcome(expected, reported)).toEqual([
        "call 0 run 1 error kind: expected 'abort', got 'timeout'",
      ]);
    });

    it('fails a run count that differs', () => {
      expect(
        compareOutcome({ runs: [{ result: 1 }, { result: 1 }] }, { runs: [{ result: 1 }] }),
      ).toEqual(['call 0: expected 2 runs, reported 1']);
    });

    it('compares the response status and headers', () => {
      const expected: IScenarioOutcome = {
        result: 1,
        response: { status: 200, headers: { 'x-a': { equals: 'b' }, 'x-b': { present: true } } },
      };
      const reported = { result: 1, response: { status: 201, headers: { 'x-a': 'c' } } };

      expect(compareOutcome(expected, reported)).toEqual([
        'call 0 response status: expected 200, got 201',
        "call 0 response header x-a: expected 'b', got 'c'",
        'call 0 response header x-b: expected a value, got no value',
      ]);
    });

    it('reads a response header sameAs from the recorded request it names', () => {
      const expected: IScenarioOutcome = {
        result: 1,
        response: { status: 200, headers: { 'x-request-id': { sameAs: 0 } } },
      };
      const reported = { result: 1, response: { status: 200, headers: { 'x-request-id': 'r2' } } };
      const recorded = [recordedRequest({ headers: { 'x-request-id': 'r1' } })];

      const failures = requestLogComparisonService.compare(
        expectation({ requests: [expectedRequest()], outcomes: [expected] }),
        recorded,
        driverReport({ outcomes: [reported] }),
      );

      expect(failures).toEqual([
        "call 0 response header x-request-id: expected the value of request 0 ('r1'), got 'r2'",
      ]);
    });

    it('fails a missing response', () => {
      expect(compareOutcome({ result: 1, response: { status: 200 } }, { result: 1 })).toEqual([
        'call 0 response: expected status 200, got no response',
      ]);
    });
  });

  describe('origins and faults', () => {
    it.each<[string, string[], string[], string[]]>([
      ['the same list passes', ['https://a.invalid'], ['https://a.invalid'], []],
      [
        'an extra origin fails',
        ['https://a.invalid'],
        ['https://a.invalid', 'https://b.invalid'],
        ['origins: expected ["https://a.invalid"], got ["https://a.invalid","https://b.invalid"]'],
      ],
      [
        'another order fails',
        ['https://a.invalid', 'https://b.invalid'],
        ['https://b.invalid', 'https://a.invalid'],
        [
          'origins: expected ["https://a.invalid","https://b.invalid"], got ["https://b.invalid","https://a.invalid"]',
        ],
      ],
    ])('origins: %s', (_, origins, requestedOrigins, failures) => {
      expect(
        requestLogComparisonService.compare(
          expectation({ origins }),
          [],
          driverReport({ requestedOrigins }),
        ),
      ).toEqual(failures);
    });

    it('fails a refused origin even when no origins are expected', () => {
      const report = driverReport({ refusedOrigins: ['http://example.com'] });

      expect(requestLogComparisonService.compare(expectation(), [], report)).toEqual([
        'the driver refused origin http://example.com',
      ]);
    });

    it('passes logs that hold each present text and no absent one', () => {
      const report = driverReport({
        logs: ['debug [log_1] sending request { authorization: "***" }'],
      });

      expect(
        requestLogComparisonService.compare(
          expectation({ logs: { present: ['sending request'], absent: ['secret_k'] } }),
          [],
          report,
        ),
      ).toEqual([]);
    });

    it('fails a present text no line holds, and each line that holds an absent one', () => {
      const report = driverReport({ logs: ['info a', 'debug secret_k', 'debug secret_k again'] });

      expect(
        requestLogComparisonService.compare(
          expectation({ logs: { present: ['sending request'], absent: ['secret_k'] } }),
          [],
          report,
        ),
      ).toEqual([
        "logs: no line contains 'sending request'",
        "logs: line 1 contains 'secret_k'",
        "logs: line 2 contains 'secret_k'",
      ]);
    });

    it('fails a fault', () => {
      const report = driverReport({ faults: ['unknown target accounts.nope'] });

      expect(requestLogComparisonService.compare(expectation(), [], report)).toEqual([
        'driver fault: unknown target accounts.nope',
      ]);
    });
  });
});
