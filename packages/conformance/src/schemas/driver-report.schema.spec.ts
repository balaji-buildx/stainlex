import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';

import { ErrorKind } from '../enums/error-kind.enum.js';
import type { IDriverReport } from '../interfaces/i-driver-report.js';
import { driverReportSchema } from './driver-report.schema.js';

const isDriverReport = new Ajv().compile<IDriverReport>(driverReportSchema);

/** A valid error with null status, request id and error class. */
const validError = {
  kind: ErrorKind.connection,
  className: 'APIConnectionError',
  message: 'fetch failed',
  status: null,
  requestID: null,
  errorClass: null,
};

/** A report with one result, one error, and a concurrent call. */
const validReport = {
  outcomes: [
    { result: { id: 'a' } },
    { error: validError },
    { runs: [{ result: 1 }, { result: null, response: { status: 200, headers: { a: 'b' } } }] },
  ],
  requestedOrigins: ['https://api.conformance.invalid'],
  refusedOrigins: [],
  faults: [],
  logs: ['debug [log_000000] sending request'],
};

describe('driverReportSchema', () => {
  it('accepts a full report, with null status and request id', () => {
    expect(isDriverReport(validReport)).toBe(true);
  });

  it('accepts a missing target as missing: true (task 66)', () => {
    expect(isDriverReport({ ...validReport, outcomes: [{ missing: true }] })).toBe(true);
  });

  it('accepts a status error with its neutral error class (M2a task 31)', () => {
    const notFound = { ...validError, status: 404, errorClass: 'not_found' };

    expect(isDriverReport({ ...validReport, outcomes: [{ error: notFound }] })).toBe(true);
  });

  it.each([
    ['missing: false', { ...validReport, outcomes: [{ missing: false }] }],
    ['a missing faults list', { ...validReport, faults: undefined }],
    ['a missing logs list (M2a task 34)', { ...validReport, logs: undefined }],
    ['a log line that is not text', { ...validReport, logs: [1] }],
    ['an unknown top-level key', { ...validReport, lines: [] }],
    [
      'an unknown error kind',
      { ...validReport, outcomes: [{ error: { ...validError, kind: 'other' } }] },
    ],
    [
      'an error with no error class (M2a task 31)',
      { ...validReport, outcomes: [{ error: { ...validError, errorClass: undefined } }] },
    ],
    ['an unknown key in a run', { ...validReport, outcomes: [{ runs: [{ value: 1 }] }] }],
    [
      'a non-string header value',
      { ...validReport, outcomes: [{ response: { status: 200, headers: { a: 1 } } }] },
    ],
    [
      'an upper-case response header name',
      {
        ...validReport,
        outcomes: [{ response: { status: 200, headers: { 'Content-Type': 'a' } } }],
      },
    ],
  ])('refuses %s', (_, report) => {
    expect(isDriverReport(JSON.parse(JSON.stringify(report)))).toBe(false);
  });
});
