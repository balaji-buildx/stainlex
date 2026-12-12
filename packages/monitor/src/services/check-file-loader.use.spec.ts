import { describe, expect, it } from 'vitest';

import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { buildCheckFileLoader, writeMonitorDirectory } from './check-file-loader.spec-support.js';

const loader = buildCheckFileLoader();

/** A check whose steps are the given YAML step lines, each already indented as a sequence entry. */
const checkOf = (name: string, steps: readonly string[]): string =>
  [`name: ${name}`, 'steps:', ...steps, ''].join('\n');

describe('CheckFileLoaderService, use steps (F48, 2026-12-12)', () => {
  it('replaces a use step with the steps of the check it names, numbered and labelled in place', () => {
    const directory = writeMonitorDirectory({
      'login.monitor.yml': checkOf('login', [
        '  - request: { method: POST, url: "https://api.example.test/login/{{env.LOGIN_USER}}" }',
        '    extract: [{ from: json, path: $.token, as: token }]',
      ]),
      'orders.monitor.yml': checkOf('orders', [
        '  - use: login',
        '  - name: list orders',
        '    request: { method: GET, url: "https://api.example.test/orders" }',
      ]),
    });

    const load = loader.load(directory);
    const orders = load.checks.find((check) => check.file.name === 'orders');

    expect(load.diagnostics).toEqual([]);
    expect(orders?.steps.map(({ index, label }) => [index, label])).toEqual([
      [1, 'login / POST https://api.example.test/login/{{env.LOGIN_USER}}'],
      [2, 'list orders'],
    ]);
    expect(orders?.steps[0]?.config.extract).toEqual([
      { from: 'json', path: '$.token', as: 'token' },
    ]);
    expect(orders?.environmentNames).toEqual(['LOGIN_USER']);
    expect(orders?.file.steps[0]).toEqual({ use: 'login' });
  });

  it('expands a use inside a used check', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': checkOf('a', ['  - use: b']),
      'b.monitor.yml': checkOf('b', ['  - use: c', '  - pause: 1s']),
      'c.monitor.yml': checkOf('c', ['  - pause: 2s']),
    });

    const a = loader.load(directory).checks.find((check) => check.file.name === 'a');

    expect(a?.steps.map(({ index, label }) => [index, label])).toEqual([
      [1, 'b / c / pause 2s'],
      [2, 'b / pause 1s'],
    ]);
  });

  it('refuses a use of an unknown check with Monitor/UsedCheckUnknown at the step, and leaves the check out', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': checkOf('a', ['  - pause: 1s', '  - use: missing']),
      'b.monitor.yml': checkOf('b', ['  - use: a']),
    });

    const load = loader.load(directory);

    expect(load.checks).toEqual([]);
    expect(
      load.diagnostics.map(({ code, severity, location }) => [
        code,
        severity,
        location.config?.keyPath,
      ]),
    ).toEqual([
      ['Monitor/UsedCheckUnknown', DiagnosticSeverity.error, 'steps[1].use'],
      ['Monitor/UsedCheckUnknown', DiagnosticSeverity.error, 'steps[0].use'],
    ]);
    expect(load.diagnostics[0]?.message).toContain('"missing"');
    expect(load.diagnostics[1]?.message).toContain('b -> a -> missing');
  });

  it('refuses a cycle with Monitor/UsedCheckCycle on every check in it', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': checkOf('a', ['  - use: b']),
      'b.monitor.yml': checkOf('b', ['  - use: a']),
      'self.monitor.yml': checkOf('self', ['  - use: self']),
      'fine.monitor.yml': checkOf('fine', ['  - pause: 1s']),
    });

    const load = loader.load(directory);

    expect(load.checks.map((check) => check.file.name)).toEqual(['fine']);
    expect(load.diagnostics.map(({ code, message }) => [code, message])).toEqual([
      ['Monitor/UsedCheckCycle', expect.stringContaining('a -> b -> a')],
      ['Monitor/UsedCheckCycle', expect.stringContaining('b -> a -> b')],
      ['Monitor/UsedCheckCycle', expect.stringContaining('self -> self')],
    ]);
  });

  it('refuses a use step that also asserts or sends a request, by the schema', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': checkOf('a', ['  - pause: 1s']),
      'b.monitor.yml': checkOf('b', [
        '  - use: a',
        '    assert: [{ source: status, is: equals, value: 200 }]',
      ]),
      'c.monitor.yml': checkOf('c', [
        '  - use: a',
        '    request: { method: GET, url: "https://api.example.test/" }',
      ]),
    });

    const load = loader.load(directory);

    expect(load.checks.map((check) => check.file.name)).toEqual(['a']);
    expect(new Set(load.diagnostics.map(({ code }) => code))).toEqual(
      new Set(['Monitor/CheckFileInvalid']),
    );
    const files = load.diagnostics.map(({ location }) => location.config?.file.slice(-13));
    expect(new Set(files)).toEqual(new Set(['b.monitor.yml', 'c.monitor.yml']));
  });

  it('accepts an extraction from the text body, which takes no path or name', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': checkOf('a', [
        '  - request: { method: GET, url: "https://api.example.test/" }',
        '    extract: [{ from: text, as: body }]',
      ]),
      'b.monitor.yml': checkOf('b', [
        '  - request: { method: GET, url: "https://api.example.test/" }',
        '    extract: [{ from: text, path: $.x, as: body }]',
      ]),
    });

    const load = loader.load(directory);

    expect(load.checks.map((check) => check.file.name)).toEqual(['a']);
  });

  it('refuses variables on a step that is not a use step (fix round 3, I4)', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': checkOf('a', [
        '  - request: { method: GET, url: "https://api.example.test/" }',
        '    variables: { x: "{{y}}" }',
      ]),
    });

    const load = loader.load(directory);

    expect(load.checks).toEqual([]);
    expect(new Set(load.diagnostics.map(({ code }) => code))).toEqual(
      new Set(['Monitor/CheckFileInvalid']),
    );
  });

  it("merges a used check's own variables under the caller's (fix round 3, M3)", () => {
    const directory = writeMonitorDirectory({
      'login.monitor.yml': [
        'name: login',
        'variables: { region: eu, tier: free }',
        'steps:',
        '  - pause: 1s',
        '',
      ].join('\n'),
      'orders.monitor.yml': [
        'name: orders',
        'variables: { tier: paid }',
        'steps:',
        '  - use: login',
        '',
      ].join('\n'),
    });

    const orders = loader.load(directory).checks.find((check) => check.file.name === 'orders');

    expect(orders?.file.variables).toEqual({ region: 'eu', tier: 'paid' });
  });
});
