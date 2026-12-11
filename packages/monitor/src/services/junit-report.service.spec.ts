import { describe, expect, it } from 'vitest';

import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorCheckResult } from '../interfaces/i-monitor-check-result.js';
import type { IMonitorStepResult } from '../interfaces/i-monitor-step-result.js';
import { JunitReportService } from './junit-report.service.js';
import { RunReportService } from './run-report.service.js';

const junit = new JunitReportService();
const reports = new RunReportService();

/** A step with the given status and nothing else. */
function stepOf(
  index: number,
  label: string,
  status: MonitorStepStatus,
  extra: Partial<IMonitorStepResult> = {},
): IMonitorStepResult {
  return {
    index,
    label,
    status,
    failure: null,
    request: null,
    response: null,
    assertions: [],
    extracted: [],
    logLines: [],
    scriptsRun: 0,
    scriptsPassed: 0,
    ...extra,
  };
}

/** A check of the given steps. */
function checkOf(
  name: string,
  status: MonitorCheckStatus,
  steps: IMonitorStepResult[],
): IMonitorCheckResult {
  return {
    name,
    file: `monitors/${name}.monitor.yml`,
    status,
    attempts: 1,
    maxAttempts: 1,
    durationMs: 1500,
    steps,
    recovered: false,
    missedRuns: 0,
    overlapSkipped: 0,
  };
}

/** The run report of the checks given, built the way a run builds it. */
function reportOf(checks: IMonitorCheckResult[]): ReturnType<RunReportService['buildReport']> {
  return reports.buildReport({
    label: 'nightly',
    startedAt: new Date('2026-12-11T10:00:00.000Z'),
    finishedAt: new Date('2026-12-11T10:00:05.000Z'),
    results: checks,
    notifications: [],
    diagnostics: [],
  });
}

describe('JunitReportService (F48, task 942)', () => {
  it('writes one testsuite per check and one testcase per step', () => {
    const xml = junit.toJunit(
      reportOf([
        checkOf('b-check', MonitorCheckStatus.passed, [
          stepOf(1, 'GET /a', MonitorStepStatus.passed),
          stepOf(2, 'GET /b', MonitorStepStatus.passed),
        ]),
        checkOf('a-check', MonitorCheckStatus.failed, [
          stepOf(1, 'GET /c', MonitorStepStatus.failed, {
            failure: { kind: MonitorFailureKind.timeout, reason: 'no response in 30000 ms' },
            response: { status: 504, timeMs: 250, sizeBytes: 3, excerpt: 'gone' },
          }),
        ]),
      ]),
    );
    expect(xml).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<testsuites name="nightly" tests="3" failures="1" time="3.000">',
        '  <testsuite name="a-check" tests="1" failures="1" skipped="0" time="1.500">',
        '    <testcase name="1. GET /c" classname="a-check" time="0.250">',
        '      <failure message="timeout: no response in 30000 ms" type="timeout">timeout: no response in 30000 ms',
        'Response: 504 in 250 ms',
        'gone</failure>',
        '    </testcase>',
        '  </testsuite>',
        '  <testsuite name="b-check" tests="2" failures="0" skipped="0" time="1.500">',
        '    <testcase name="1. GET /a" classname="b-check" time="0.000"/>',
        '    <testcase name="2. GET /b" classname="b-check" time="0.000"/>',
        '  </testsuite>',
        '</testsuites>',
        '',
      ].join('\n'),
    );
    expect(junit.toJunit(reportOf([]))).toContain('<testsuites name="nightly" tests="0"');
  });

  it('escapes & < > " in messages', () => {
    const xml = junit.toJunit(
      reportOf([
        checkOf('c', MonitorCheckStatus.failed, [
          stepOf(1, `GET /a?x=1&y="2"`, MonitorStepStatus.failed, {
            assertions: [
              {
                description: 'body',
                status: MonitorStepStatus.failed,
                expected: `<a href='x'>`,
                actual: 'a & b\u0000',
              },
            ],
          }),
        ]),
      ]),
    );
    expect(xml).toContain('name="1. GET /a?x=1&amp;y=&quot;2&quot;"');
    expect(xml).toContain('message="body: expected &lt;a href=&#39;x&#39;&gt;, got a &amp; b"');
    expect(xml.includes('\u0000')).toBe(false);
    expect(xml).not.toMatch(/&amp;(amp|lt|gt|quot);/);
  });

  it('marks a skipped step <skipped/>', () => {
    const xml = junit.toJunit(
      reportOf([
        checkOf('c', MonitorCheckStatus.failed, [
          stepOf(1, 'GET /a', MonitorStepStatus.skipped),
          stepOf(2, 'GET /b', MonitorStepStatus.notRun),
        ]),
      ]),
    );
    expect(xml).toContain(
      '<testcase name="1. GET /a" classname="c" time="0.000">\n      <skipped/>\n    </testcase>',
    );
    expect(xml).toContain('skipped="2"');
  });

  it('renders a failed check with no steps as one failed testcase', () => {
    const xml = junit.toJunit(reportOf([checkOf('c', MonitorCheckStatus.failed, [])]));
    expect(xml).toContain('<testsuites name="nightly" tests="1" failures="1"');
    expect(xml).toContain('<testsuite name="c" tests="1" failures="1" skipped="0"');
    expect(xml).toContain(
      '<testcase name="c: check" classname="c" time="0.000">\n      <failure message="check failed outside any step" type="check">',
    );
  });

  it('renders a skipped check with no steps as one skipped testcase', () => {
    const xml = junit.toJunit(reportOf([checkOf('c', MonitorCheckStatus.skipped, [])]));
    expect(xml).toContain('<testsuite name="c" tests="1" failures="0" skipped="1"');
    expect(xml).toContain(
      '<testcase name="c: check" classname="c" time="0.000">\n      <skipped/>\n    </testcase>',
    );
  });

  it('adds no check testcase when a step already shows the failure', () => {
    const xml = junit.toJunit(
      reportOf([
        checkOf('c', MonitorCheckStatus.failed, [stepOf(1, 'GET /a', MonitorStepStatus.failed)]),
      ]),
    );
    expect(xml).not.toContain('c: check');
  });

  it('redacts secrets in failure text', () => {
    const secret = 'sk-live-0123456789abcdef';
    const result = checkOf('c', MonitorCheckStatus.failed, [
      stepOf(1, 'GET /a', MonitorStepStatus.failed, {
        failure: { kind: MonitorFailureKind.network, reason: `refused ${secret}` },
        response: { status: 401, timeMs: 1, sizeBytes: 2, excerpt: `key=${secret}` },
      }),
    ]);
    const redacted = reports.redact(
      {
        label: 'nightly',
        startedAt: new Date('2026-12-11T10:00:00.000Z'),
        finishedAt: new Date('2026-12-11T10:00:05.000Z'),
        results: [result],
        notifications: [],
        diagnostics: [],
      },
      { secrets: [{ name: 'API_KEY', value: secret }] },
    );
    const xml = junit.toJunit(reports.buildReport(redacted));
    expect(xml).not.toContain(secret);
    expect(xml).toContain('refused {{env.API_KEY}}');
  });
});
