import { createSourcePositionsModule } from '@stainlex/source-positions';

import { createConformanceModule } from '../conformance.module.js';
import type { IDriverReport } from '../interfaces/i-driver-report.js';
import type { IExpectedRequest } from '../interfaces/i-expected-request.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IScenarioExpectation } from '../interfaces/i-scenario-expectation.js';

/** The module's request-log comparison, for the specs that compare logs; none runs a driver. */
export const { requestLogComparisonService } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  // These specs run no driver; a scenario run would reject.
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);

/**
 * Builds a recorded request: a matched `GET /a` with no query, body or headers, stamped at 0 ms.
 *
 * @param overrides - the fields that differ.
 * @returns the recorded request.
 */
export function recordedRequest(overrides: Partial<IRecordedRequest> = {}): IRecordedRequest {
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
 * Builds an expected request matching {@link recordedRequest}'s defaults.
 *
 * @param overrides - the fields that differ.
 * @returns the expected request.
 */
export function expectedRequest(overrides: Partial<IExpectedRequest> = {}): IExpectedRequest {
  return { method: 'GET', path: '/a', ...overrides };
}

/**
 * Builds an expectation with no requests and no outcomes.
 *
 * @param overrides - the fields that differ.
 * @returns the expectation.
 */
export function expectation(overrides: Partial<IScenarioExpectation> = {}): IScenarioExpectation {
  return { requests: [], outcomes: [], ...overrides };
}

/**
 * Builds a clean driver report: no outcomes, origins, faults or log lines.
 *
 * @param overrides - the fields that differ.
 * @returns the report.
 */
export function driverReport(overrides: Partial<IDriverReport> = {}): IDriverReport {
  return {
    outcomes: [],
    requestedOrigins: [],
    refusedOrigins: [],
    faults: [],
    logs: [],
    ...overrides,
  };
}
