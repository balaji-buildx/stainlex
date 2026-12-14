import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { buildCheckFileLoader, writeMonitorDirectory } from './check-file-loader.spec-support.js';

const loader = buildCheckFileLoader();

/** A check with one request step, as text. */
const minimalCheck = (name: string, extra = ''): string => `name: ${name}
${extra}steps:
  - request: { method: GET, path: /owners }
`;

describe('CheckFileLoaderService', () => {
  it.each([
    ['is missing', join(writeMonitorDirectory({}), 'nothere')],
    ['is a file', join(writeMonitorDirectory({ 'a.txt': 'not a directory' }), 'a.txt')],
  ])(
    'refuses a check directory that %s as invalid usage, never the raw file-system error',
    (_case, directory) => {
      let thrown: unknown = null;
      try {
        loader.load(directory);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toMatchObject({
        code: 'checkDirectoryMissing',
        exitCode: 2,
        message: `No checks directory at ${directory}. Create it, or name another with --dir.`,
      });
    },
  );

  it('locates a schema error at its line and column', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': 'name: a\nretries: 9\nsteps:\n  - pause: 2s\n',
    });
    const load = loader.load(directory);
    const [diagnostic] = load.diagnostics;
    expect(diagnostic?.code).toBe('Monitor/CheckFileInvalid');
    expect(diagnostic?.severity).toBe(DiagnosticSeverity.error);
    expect(diagnostic?.location.config).toMatchObject({ line: 2, column: 1, keyPath: 'retries' });
    expect(diagnostic?.location.config?.file.endsWith('a.monitor.yml')).toBe(true);
    expect(load.checks).toEqual([]);
  });

  it('keeps loading after an invalid file', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': 'name: [oops\n',
      'b.monitor.yml': minimalCheck('b'),
    });
    const load = loader.load(directory);
    expect(load.checks.map((check) => check.file.name)).toEqual(['b']);
    expect(load.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      'Monitor/CheckFileInvalid',
    ]);
  });

  it('raises CheckNameDuplicate on the second file', () => {
    const directory = writeMonitorDirectory({
      'b.monitor.yml': minimalCheck('same'),
      'a.monitor.yml': minimalCheck('same'),
    });
    const load = loader.load(directory);
    expect(load.checks.map((check) => check.path.endsWith('a.monitor.yml'))).toEqual([true]);
    const [diagnostic] = load.diagnostics;
    expect(diagnostic?.code).toBe('Monitor/CheckNameDuplicate');
    expect(diagnostic?.location.config?.file.endsWith('b.monitor.yml')).toBe(true);
    expect(diagnostic?.location.config?.keyPath).toBe('name');
  });

  it('refuses a JSONPath the subset does not cover, in an assertion and an extraction', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request: { method: GET, path: /o }
    assert:
      - { source: json, path: "$..id", is: notEmpty }
    extract:
      - { from: json, path: "$.a[*]", as: x }
`,
    });
    const load = loader.load(directory);
    expect(load.checks).toEqual([]);
    expect(load.diagnostics.map((d) => [d.code, d.location.config?.keyPath])).toEqual([
      ['Monitor/JsonPathUnsupported', 'steps[0].assert[0].path'],
      ['Monitor/JsonPathUnsupported', 'steps[0].extract[0].path'],
    ]);
  });

  it('collects the env names a check uses, scripts included', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
slack: { webhook: "{{env.SLACK_HOOK}}" }
variables: { v: "{{env.VAR_ONE}}" }
steps:
  - request:
      method: POST
      path: /o
      headers: { X-Trace: "{{env.TRACE}}" }
      json: { nested: ["{{env.IN_JSON}}"] }
    scripts:
      before: "const t = '{{env.IN_SCRIPT}}'; // \\\\{{env.ESCAPED}}"
  - call: cards.retrieve
    with: { id: "{{env.TRACE}}" }
`,
    });
    const [check] = loader.load(directory).checks;
    expect(check?.environmentNames).toEqual([
      'IN_JSON',
      'IN_SCRIPT',
      'SLACK_HOOK',
      'TRACE',
      'VAR_ONE',
    ]);
  });

  it('warns on a literal Authorization header and keeps the check', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request:
      method: GET
      path: /o
      headers: { Authorization: "Bearer abc123", Accept: "application/json" }
`,
    });
    const load = loader.load(directory);
    expect(load.checks).toHaveLength(1);
    expect(load.diagnostics).toHaveLength(1);
    expect(load.diagnostics[0]).toMatchObject({
      code: 'Monitor/LiteralSecret',
      severity: DiagnosticSeverity.warning,
    });
    expect(load.diagnostics[0]?.location.config?.keyPath).toBe(
      'steps[0].request.headers.Authorization',
    );
    expect(JSON.stringify(load.diagnostics)).not.toContain('abc123');
  });

  it('warns on a secret-shaped literal in a json body', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request:
      method: POST
      path: /o
      json: { note: "aZ3kP9xQ7mR2tW5yB8nC1vD4", nested: { list: ["Bearer abc123", "{{env.OK}}"] } }
`,
    });
    const load = loader.load(directory);
    expect(load.checks).toHaveLength(1);
    expect(load.diagnostics.map((d) => [d.code, d.location.config?.keyPath])).toEqual([
      ['Monitor/LiteralSecret', 'steps[0].request.json.note'],
      ['Monitor/LiteralSecret', 'steps[0].request.json.nested.list[0]'],
    ]);
    expect(JSON.stringify(load.diagnostics)).not.toMatch(/aZ3kP9|abc123/);
  });

  it('warns on an api_key in a url query string', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request: { method: GET, url: "https://x.test/v1/o?page=2&api_key=plainvalue" }
`,
    });
    const load = loader.load(directory);
    expect(load.diagnostics).toHaveLength(1);
    expect(load.diagnostics[0]?.message).toContain('api_key');
    expect(load.diagnostics[0]?.location.config?.keyPath).toBe('steps[0].request.url');
    expect(JSON.stringify(load.diagnostics)).not.toContain('plainvalue');
  });

  it('warns on a password in a form-encoded text body and in a path segment (final review B-C1, B-I5)', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request: { method: POST, path: /token, text: "username=admin&password=hunter2" }
  - request: { method: GET, path: /keys/aZ3kP9xQ7mR2tW5yB8nC1vD4 }
`,
    });
    const load = loader.load(directory);
    expect(load.diagnostics.map((d) => [d.code, d.location.config?.keyPath])).toEqual([
      ['Monitor/LiteralSecret', 'steps[0].request.text'],
      ['Monitor/LiteralSecret', 'steps[1].request.path'],
    ]);
    expect(load.diagnostics[0]?.message).toContain('password');
    expect(JSON.stringify(load.diagnostics)).not.toMatch(/hunter2|aZ3kP9/);
  });

  it('never warns on a well-known header value for its entropy, but does on a credential in one', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request:
      method: POST
      path: /token
      headers: { Content-Type: application/x-www-form-urlencoded, Accept: "Bearer abc123" }
`,
    });
    const load = loader.load(directory);
    expect(load.diagnostics.map((d) => [d.code, d.location.config?.keyPath])).toEqual([
      ['Monitor/LiteralSecret', 'steps[0].request.headers.Accept'],
    ]);
  });

  it('exempts only a header: a body key, query, form field, variable and with entry named host or accept warn', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
variables: { accept: "aZ3kP9xQ7mR2tW5yB8nC1vD4" }
steps:
  - request:
      method: POST
      url: "https://x.test/o?accept=aZ3kP9xQ7mR2tW5yB8nC1vD4"
      form: { host: "aZ3kP9xQ7mR2tW5yB8nC1vD4" }
  - request:
      method: POST
      path: /o
      json: { accept: "aZ3kP9xQ7mR2tW5yB8nC1vD4" }
  - call: cards.retrieve
    with: { host: "aZ3kP9xQ7mR2tW5yB8nC1vD4" }
`,
    });
    const load = loader.load(directory);
    expect(load.diagnostics.map((d) => d.location.config?.keyPath)).toEqual([
      'variables.accept',
      'steps[0].request.url',
      'steps[0].request.form.host',
      'steps[1].request.json.accept',
      'steps[2].with.host',
    ]);
  });

  it('warns on a secret string literal in a script and a with payload', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - call: cards.retrieve
    with: { token: "tok-plain" }
    scripts:
      before: "const k = 'sk_live_51HabcdEFGH'; const ok = '{{env.K}}';"
`,
    });
    expect(loader.load(directory).diagnostics.map((d) => d.location.config?.keyPath)).toEqual([
      'steps[0].with.token',
      'steps[0].scripts.before',
    ]);
  });

  it('warns on a secret in a backtick template literal of a script', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request: { method: GET, path: /o }
    scripts:
      after: "const k = \`sk_live_51HabcdEFGH\`; log(\`id \${id}\`);"
`,
    });
    const diagnostics = loader.load(directory).diagnostics;
    expect(diagnostics.map((d) => [d.code, d.location.config?.keyPath])).toEqual([
      ['Monitor/LiteralSecret', 'steps[0].scripts.after'],
    ]);
    expect(JSON.stringify(diagnostics)).not.toContain('sk_live_51HabcdEFGH');
  });

  it('accepts an env-referenced Authorization header without a warning', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': `name: a
steps:
  - request: { method: GET, path: /o, headers: { Authorization: "Bearer {{env.T}}" } }
`,
    });
    expect(loader.load(directory).diagnostics).toEqual([]);
  });

  it('raises SlackWebhookMissing for a webhook that is not one env reference', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': minimalCheck('a', 'slack: { webhook: "https://hooks.example/x" }\n'),
      'b.monitor.yml': minimalCheck('b', 'slack: {}\n'),
    });
    const load = loader.load(directory);
    expect(load.checks).toEqual([]);
    expect(load.diagnostics.map((d) => d.code)).toEqual([
      'Monitor/SlackWebhookMissing',
      'Monitor/SlackWebhookMissing',
    ]);
  });

  it('raises ScheduleInvalid for a bad duration and for a cron without five fields', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': minimalCheck('a', 'schedule: { every: 90s }\n'),
      'b.monitor.yml': minimalCheck('b', 'schedule: { cron: "*/5 * * *" }\n'),
      'c.monitor.yml': minimalCheck('c', 'schedule: { every: 5m, cron: "* * * * *" }\n'),
    });
    const load = loader.load(directory);
    expect(load.checks).toEqual([]);
    expect(load.diagnostics.map((d) => d.code)).toEqual([
      'Monitor/ScheduleInvalid',
      'Monitor/ScheduleInvalid',
      'Monitor/ScheduleInvalid',
    ]);
  });

  it('raises ScheduleInvalid for a cron that never fires', () => {
    const directory = writeMonitorDirectory({
      'a.monitor.yml': minimalCheck('a', 'schedule: { cron: "0 0 31 2 *" }\n'),
    });
    const load = loader.load(directory);
    expect(load.checks).toEqual([]);
    expect(load.diagnostics.map((d) => d.code)).toEqual(['Monitor/ScheduleInvalid']);
  });

  it('loads checks sorted by path, with their schedule, steps and positions', () => {
    const directory = writeMonitorDirectory({
      'z.monitor.yml': minimalCheck('zed', 'schedule: { cron: "*/5 * * * *" }\n'),
      'nested/m.monitor.yml': minimalCheck('mid'),
      'a.monitor.yml': `name: alpha
schedule: { every: 2h }
timeoutMs: 5000
steps:
  - name: list owners
    request: { method: GET, path: /owners }
  - request: { method: POST, url: "https://x.test/v1/o" }
    timeoutMs: 100
  - call: cards.retrieve
  - pause: 3s
`,
    });
    const load = loader.load(directory);
    expect(load.checks.map((check) => check.file.name)).toEqual(['alpha', 'mid', 'zed']);
    const [alpha, , zed] = load.checks;
    expect(alpha?.schedule).toEqual({ everyMs: 7_200_000, cron: null });
    expect(zed?.schedule).toEqual({ everyMs: null, cron: '*/5 * * * *' });
    expect(alpha?.steps.map((step) => [step.index, step.label, step.timeoutMs])).toEqual([
      [1, 'list owners', 5000],
      [2, 'POST https://x.test/v1/o', 100],
      [3, 'cards.retrieve', 5000],
      [4, 'pause 3s', 5000],
    ]);
    expect(zed?.steps[0]).toMatchObject({ label: 'GET /owners', timeoutMs: 30_000 });
    expect(alpha?.positions.positionOf(['steps', '0'])).toMatchObject({ line: 5 });
  });

  it('warns on a secret-shaped value in environments.yml', () => {
    const directory = writeMonitorDirectory({
      'environments.yml': `environments:
  production:
    baseUrl: "https://api.test"
    variables: { apiKey: "plainvalue" }
    headers: { Authorization: "Bearer {{env.T}}", X-Trace: "abc" }
`,
    });
    const load = loader.load(directory);
    expect(load.environments).not.toBeNull();
    expect(load.diagnostics).toHaveLength(1);
    expect(load.diagnostics[0]).toMatchObject({ code: 'Monitor/LiteralSecret' });
    expect(load.diagnostics[0]?.location.config?.keyPath).toBe(
      'environments.production.variables.apiKey',
    );
  });

  it('answers a null schedule for a file without one', () => {
    const directory = writeMonitorDirectory({ 'q.monitor.yml': minimalCheck('q') });
    expect(loader.load(directory).checks[0]?.schedule).toBeNull();
  });

  it('reads environments.yml, and answers null when it is absent or invalid', () => {
    const present = writeMonitorDirectory({
      'environments.yml': 'environments:\n  production: { baseUrl: "https://api.test" }\n',
    });
    expect(loader.load(present).environments).toEqual({
      environments: { production: { baseUrl: 'https://api.test' } },
    });
    expect(loader.load(writeMonitorDirectory({})).environments).toBeNull();
    const invalid = loader.load(writeMonitorDirectory({ 'environments.yml': 'environments: 3\n' }));
    expect(invalid.environments).toBeNull();
    expect(invalid.diagnostics.map((d) => d.code)).toEqual(['Monitor/CheckFileInvalid']);
  });
});
