import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';

import { ErrorKind } from '../enums/error-kind.enum.js';
import type { IDriverReport } from '../interfaces/i-driver-report.js';
import { driverReportSchema } from './driver-report.schema.js';

const isDriverReport = new Ajv().compile<IDriverReport>(driverReportSchema);

/** A report with one result, one error with null status and request id, and a concurrent call. */
const validReport = {
  outcomes: [
    { result: { id: 'a' } },
    {
      error: {
        kind: ErrorKind.connection,
        className: 'APIConnectionError',
        message: 'fetch failed',
        status: null,
        requestID: null,
      },
    },
    { runs: [{ result: 1 }, { result: null, response: { status: 200, headers: { a: 'b' } } }] },
  ],
  requestedOrigins: ['https://api.conformance.invalid'],
  refusedOrigins: [],
  faults: [],
};

describe('driverReportSchema', () => {
  it('accepts a full report, with null status and request id', () => {
    expect(isDriverReport(validReport)).toBe(true);
  });

  it.each([
    ['a missing faults list', { ...validReport, faults: undefined }],
    ['an unknown top-level key', { ...validReport, logs: [] }],
    ['an unknown error kind', { ...validReport, outcomes: [{ error: { kind: 'other' } }] }],
    ['an unknown key in a run', { ...validReport, outcomes: [{ runs: [{ value: 1 }] }] }],
    [
      'a non-string header value',
      { ...validReport, outcomes: [{ response: { status: 200, headers: { a: 1 } } }] },
    ],
  ])('refuses %s', (_, report) => {
    expect(isDriverReport(JSON.parse(JSON.stringify(report)))).toBe(false);
  });
});
