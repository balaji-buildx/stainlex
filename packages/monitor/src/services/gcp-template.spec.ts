import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { parse, parseDocument } from 'yaml';

import { MonitorRunnerTarget } from '../enums/monitor-runner-target.enum.js';
import type { IGcpServiceTemplate } from '../interfaces/i-gcp-service-template.js';
import { buildCheckFileLoader, writeMonitorDirectory } from './check-file-loader.spec-support.js';
import { CheckFileWriterService } from './check-file-writer.service.js';
import { MonitorInitService } from './monitor-init.service.js';
import { ScheduleService } from './schedule.service.js';

const sentinelSecret = 'sekret-value-123';

const check = `name: a
schedule: { every: 10m }
steps:
  - request:
      method: GET
      path: /owners
      headers:
        x-0: '{{env.ZED_KEY}}'
        x-1: '{{env.ALPHA_KEY}}'
        x-2: '{{env.CARDS_TOKEN}}'
`;

/** The one copy of the variable names, which the deploy templates must repeat as text. */
const runnerEnvironmentConstant = readFileSync(
  fileURLToPath(
    new URL(
      '../../../monitor-runners/src/constants/runner-environment.constant.ts',
      import.meta.url,
    ),
  ),
  'utf8',
);

/** The three files `init --target gcp-cloud-run` writes. */
interface IWrittenGcpFiles {
  service: string;
  script: string;
  dockerfile: string;
}

/** Runs `init --target gcp-cloud-run` over a one-check directory and returns the three written files. */
const writeFiles = (): IWrittenGcpFiles => {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-gcp-template-'));
  new MonitorInitService(
    buildCheckFileLoader(),
    new ScheduleService(),
    new CheckFileWriterService(root),
    '1.2.3',
  ).init({
    ci: MonitorRunnerTarget.gcpCloudRun,
    checkDirectory: writeMonitorDirectory({ 'a.monitor.yml': check }),
    outputPath: null,
  });
  return {
    service: readFileSync(join(root, 'service.yaml'), 'utf8'),
    script: readFileSync(join(root, 'deploy-cloud-run.sh'), 'utf8'),
    dockerfile: readFileSync(join(root, 'Dockerfile.cloud-run'), 'utf8'),
  };
};

/** Parses the written `service.yaml` and fails on any syntax error. */
const parseService = (text: string): IGcpServiceTemplate => {
  expect(parseDocument(text).errors).toEqual([]);
  return parse(text) as IGcpServiceTemplate;
};

/** The script's lines that are not comments or blank. */
const scriptCode = (script: string): string[] =>
  script.split('\n').filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));

describe('the Cloud Run deploy files', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fills the version slot and leaves no slot', () => {
    const files = writeFiles();
    for (const text of Object.values(files)) {
      expect(text).toContain('1.2.3');
      expect(text).not.toContain('__STAINLEX_VERSION__');
      expect(text).not.toContain('__ENVIRONMENT_NAME');
    }
  });

  it('sets max instances 1 and concurrency 1', () => {
    const { service, script } = writeFiles();
    const revision = parseService(service).spec.template;
    expect(revision.metadata.annotations['autoscaling.knative.dev/maxScale']).toBe('1');
    expect(revision.spec.containerConcurrency).toBe(1);
    expect(parseService(service).spec.template.spec.containers).toHaveLength(1);
    expect(scriptCode(script).join('\n')).not.toMatch(/--max-instances|--concurrency/u);
  });

  it('maps each env name from Secret Manager, sorted, and writes no value', () => {
    vi.stubEnv('ZED_KEY', sentinelSecret);
    const { service, script } = writeFiles();
    const variables = parseService(service).spec.template.spec.containers[0]?.env ?? [];
    const secrets = variables.filter((variable) => variable.valueFrom !== undefined);
    expect(secrets.map((variable) => variable.name)).toEqual([
      'ALPHA_KEY',
      'CARDS_TOKEN',
      'ZED_KEY',
    ]);
    for (const variable of secrets) {
      expect(variable.value).toBeUndefined();
      expect(variable.valueFrom?.secretKeyRef).toEqual({ name: variable.name, key: 'latest' });
    }
    expect(variables.map((variable) => variable.name)).toEqual(
      expect.arrayContaining(['STAINLEX_MONITOR_STATE', 'STAINLEX_MONITOR_REPORTS']),
    );
    for (const name of ['ALPHA_KEY', 'CARDS_TOKEN', 'ZED_KEY']) {
      expect(script).toContain(`ensure_secret ${name} "\${${name}:-}"`);
    }
    for (const text of [service, script]) {
      expect(text).not.toContain(sentinelSecret);
      expect(text).not.toContain('\r');
      expect(text).not.toContain(String.fromCodePoint(0xfffd));
    }
    expect(script).toMatch(/^set -eu$/mu);
    expect(script).not.toMatch(/\becho\b[^\n]*(\$\{?secret_value|ensure_secret)/u);
  });

  it('makes the service private and grants only the scheduler invoker', () => {
    const { service, script } = writeFiles();
    const code = scriptCode(script).join('\n');
    expect(service + code).not.toMatch(/allUsers|allAuthenticatedUsers|--allow-unauthenticated/u);
    const grants = code.match(/gcloud run services add-iam-policy-binding(?:[^\n]*\\\n)*[^\n]*/gu);
    expect(grants).toHaveLength(1);
    expect(grants?.[0]).toContain('roles/run.invoker');
    expect(grants?.[0]).toContain('serviceAccount:$' + '{SCHEDULER_ACCOUNT_EMAIL}');
    expect(code).toContain('--oidc-service-account-email');
    expect(code).toContain('--max-retry-attempts=0');
    expect(script).toMatch(/#[^\n]*retr/iu);
  });

  it('scopes the bucket grant to the one bucket with the object role', () => {
    const code = scriptCode(writeFiles().script).join('\n');
    expect(code).toContain(
      'gcloud storage buckets add-iam-policy-binding "gs://$' + '{BUCKET_NAME}"',
    );
    expect(code).toContain('roles/storage.objectUser');
    expect(code).not.toMatch(/roles\/storage\.(admin|objectAdmin)|roles\/(owner|editor)/u);
    expect(code).not.toContain('add-iam-policy-binding "projects');
  });

  it('names the runner variables as the one copy does and leaves MONITOR_ENVIRONMENT commented', () => {
    const { service } = writeFiles();
    for (const name of [
      'STAINLEX_MONITOR_STATE',
      'STAINLEX_MONITOR_REPORTS',
      'MONITOR_ENVIRONMENT',
    ]) {
      expect(runnerEnvironmentConstant).toContain(`'${name}'`);
      expect(service).toContain(name);
    }
    expect(service).toContain('# - name: MONITOR_ENVIRONMENT');
    const names = (parseService(service).spec.template.spec.containers[0]?.env ?? []).map(
      (variable) => variable.name,
    );
    expect(names).not.toContain('MONITOR_ENVIRONMENT');
  });

  it('never hard-codes a port, and marks unconfirmed fields', () => {
    const { service, script, dockerfile } = writeFiles();
    expect(service + script + dockerfile).not.toMatch(/\b(containerPort|--port|EXPOSE|PORT=)/u);
    expect(service).toContain('UNCONFIRMED');
    expect(script).toContain('UNCONFIRMED');
  });

  it('writes the same bytes on two runs', () => {
    expect(writeFiles()).toEqual(writeFiles());
  });
});
