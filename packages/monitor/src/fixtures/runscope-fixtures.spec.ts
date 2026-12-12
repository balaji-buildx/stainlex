import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IScriptedRoute } from '@stainlex/conformance';
import { describe, expect, it } from 'vitest';

import { AssumptionStatus } from '../enums/assumption-status.enum.js';
import type { IFixtureAssumption } from '../interfaces/i-fixture-assumption.js';
import type { IRunscopeFixtureEnvironment } from '../interfaces/i-runscope-fixture-environment.js';
import type { IRunscopeFixtureSchedule } from '../interfaces/i-runscope-fixture-schedule.js';
import type { IRunscopeFixtureStep } from '../interfaces/i-runscope-fixture-step.js';
import type { IRunscopeFixtureTest } from '../interfaces/i-runscope-fixture-test.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesRoot = join(here, '..', '..', '..', '..', 'test', 'fixtures', 'runscope');
const mappingPage = join(
  here,
  '..',
  '..',
  '..',
  '..',
  'wiki',
  '04-migration',
  'runscope-mapping.md',
);
const buckets = ['coverage-bucket', 'checkout-bucket', 'auth-chain-bucket', 'scripted-bucket'];
const representativeBuckets = ['checkout-bucket', 'auth-chain-bucket', 'scripted-bucket'];

/** Step keys raw 10 section 1.4 lists, including the three the API detail adds. */
const confirmedStepKeys = [
  'step_type',
  'method',
  'url',
  'note',
  'body',
  'form',
  'args',
  'auth',
  'headers',
  'fragment',
  'variables',
  'assertions',
  'scripts',
  'before_scripts',
  'skipped',
  'multipart_form',
];
/** Environment keys raw 10 section 1.2 lists. */
const confirmedEnvironmentKeys = [
  'initial_variables',
  'script',
  'script_library',
  'pre_request_scripts',
  'post_response_scripts',
  'retry_on_failure',
  'stop_on_failure',
  'verify_ssl',
  'preserve_cookies',
  'client_certificate',
  'headers',
  'auth',
  'regions',
  'remote_agents',
  'emails',
  'webhooks',
  'integrations',
  'parent_environment_id',
];
/** Step types raw 10 section 1.2 confirms: the export's `request` and the Terraform provider's four. */
const confirmedStepTypes = ['request', 'pause', 'condition', 'subtest', 'ghost'];
/**
 * Sources and comparisons confirmed: raw 10's, then those real exports show (mapping page, dated 2026-12-12).
 */
const confirmedSources = [
  'response_status',
  'response_json',
  'response_time',
  'response_text',
  'response_headers',
  'response_size',
];
const confirmedComparisons = [
  'equal',
  'equal_number',
  'is_less_than_or_equal',
  'not_equal',
  'contains',
  'does_not_contain',
  'has_key',
  'has_value',
  'is_a_number',
  'is_less_than',
  'is_greater_than',
  'is_greater_than_or_equal',
  'empty',
  'not_empty',
];
/** Auth types confirmed by real exports (2026-12-12). */
const confirmedAuthTypes = ['basic'];
/** Globals and members raw 11 section 4 leaves UNCONFIRMED that a fixture script may use. */
const unconfirmedShimGlobals =
  /(^|[^\w.$])(_|moment|CryptoJS|JSON|variables\.get|variables\.set)\b/g;

/** The mapping page's label for a step type, an assertion source or a comparison, and the export name the fixtures use. */
const exportNames = new Map<string, string>([
  ['Ghost Inspector step', 'ghost'],
  ['MCP', 'mcp'],
  ['WebSocket', 'websocket'],
  ['cURL', 'curl'],
  ['incoming request', 'incoming'],
  ['Header', 'response_headers'],
  ['Text body', 'response_text'],
  ['Response size', 'response_size'],
  ['XML body', 'response_xml'],
  ['equals', 'equal'],
  ['equals (number)', 'equal_number'],
  ['less than or equal', 'is_less_than_or_equal'],
  ['not equals', 'not_equal'],
  ['empty', 'is_empty'],
  ['not empty', 'is_not_empty'],
  ['contains', 'contains'],
  ['not contains', 'does_not_contain'],
  ['has key', 'has_key'],
  ['has value', 'has_value'],
  ['is null', 'is_null'],
  ['is a number', 'is_a_number'],
  ['less than', 'is_less_than'],
  ['greater than', 'is_greater_than'],
  ['greater than or equal', 'is_greater_than_or_equal'],
  ['header', 'response_headers'],
  ['status', 'response_status'],
]);

/** Reads and parses one fixture file. */
const readJson = <T>(...segments: string[]): T =>
  JSON.parse(readFileSync(join(fixturesRoot, ...segments), 'utf8')) as T;

/** A bucket's test exports. */
const testsOf = (bucket: string): IRunscopeFixtureTest[] =>
  readJson<IRunscopeFixtureTest[]>(bucket, 'tests.json');

/** A bucket's steps, flattened. */
const stepsOf = (bucket: string): IRunscopeFixtureStep[] =>
  testsOf(bucket).flatMap((test) => test.steps);

/** A bucket's environment exports, each with the key list the file holds. */
const environmentsOf = (bucket: string): IRunscopeFixtureEnvironment[] =>
  readdirSync(join(fixturesRoot, bucket, 'environments')).map((file) =>
    readJson<IRunscopeFixtureEnvironment>(bucket, 'environments', file),
  );

/** The rows of one `## N.` section of the mapping page, as their first-column cells. */
const mappingFirstColumn = (sectionNumber: number): string[] => {
  const page = readFileSync(mappingPage, 'utf8');
  const section = page.split('\n## ').find((part) => part.startsWith(`${sectionNumber}. `)) ?? '';
  return section
    .split('\n')
    .filter(
      (line) => line.startsWith('| ') && !line.startsWith('| Runscope') && !line.startsWith('|---'),
    )
    .map((line) => line.split('|')[1]?.trim() ?? '');
};

/** Looks up the fixtures' name for a mapping label; a label the table has gained and this spec lacks fails the spec. */
const exportNameOf = (label: string): string => {
  const name = exportNames.get(label);
  expect(name, `the mapping page has a label this spec cannot map: ${label}`).toBeDefined();
  return name ?? label;
};

/** The step types, assertion sources, comparisons and extraction sources the mapping tables name, as export names. */
const requiredFromMapping = (): {
  stepTypes: string[];
  sources: string[];
  comparisons: string[];
  extractions: string[];
} => {
  const stepRows = mappingFirstColumn(1);
  const stepTypes = stepRows.flatMap((cell) => {
    const typed = /`step_type: (\w+)`/.exec(cell);
    if (typed?.[1] !== undefined) return [typed[1]];
    if (cell.startsWith('Ghost Inspector')) return [exportNameOf('Ghost Inspector step')];
    if (cell.startsWith('Newer steps:'))
      return cell.replace('Newer steps: ', '').split(', ').map(exportNameOf);
    return [];
  });
  const sources = mappingFirstColumn(2)
    .filter((cell) => !cell.startsWith('Any source name'))
    .map((cell) => /`(\w+)`/.exec(cell)?.[1] ?? exportNameOf(cell));
  const comparisons = mappingFirstColumn(3)
    .filter((cell) => !cell.startsWith('Runscope has no'))
    .flatMap((cell) => cell.replace(/ \(`\w+`\)/g, '').split(', '))
    .map(exportNameOf);
  const extractions = mappingFirstColumn(4).flatMap((cell) => {
    if (cell.startsWith('`variables[].source: ')) return [/source: (\w+)`/.exec(cell)?.[1] ?? ''];
    const others = /^Other extraction sources \((.+)\)$/.exec(cell)?.[1];
    return others === undefined ? [] : others.split(', ').map(exportNameOf);
  });
  return { stepTypes, sources, comparisons, extractions };
};

/** The script texts of a step. */
const scriptsOf = (step: IRunscopeFixtureStep): string[] => [
  ...(step.before_scripts ?? []),
  ...(step.scripts ?? []).map((script) => script.value),
];

/** Records which buckets use which names. */
type NameUse = (name: string) => void;

/** Notes the UNCONFIRMED assertion sources and comparisons and extraction sources of one step. */
const noteChecks = (step: IRunscopeFixtureStep, note: NameUse): void => {
  for (const assertion of step.assertions ?? []) {
    if (!confirmedSources.includes(assertion.source)) note(`assertion.source:${assertion.source}`);
    if (!confirmedComparisons.includes(assertion.comparison ?? ''))
      note(`assertion.comparison:${assertion.comparison}`);
  }
  for (const extraction of step.variables ?? []) {
    if (extraction.source !== 'response_json') note(`extraction.source:${extraction.source}`);
  }
};

/** Notes every UNCONFIRMED name of one step. */
const noteStep = (step: IRunscopeFixtureStep, note: NameUse): void => {
  if (!confirmedStepTypes.includes(step.step_type)) note(`step_type:${step.step_type}`);
  for (const key of Object.keys(step).filter((stepKey) => !confirmedStepKeys.includes(stepKey)))
    note(`step.field:${key}`);
  const authType = step.auth?.auth_type;
  if (authType !== undefined && !confirmedAuthTypes.includes(authType))
    note(`auth.type:${authType}`);
  noteChecks(step, note);
  for (const script of scriptsOf(step)) {
    for (const match of script.matchAll(unconfirmedShimGlobals)) note(`shim:${match[2]}`);
  }
};

/** Notes every UNCONFIRMED name of one environment. */
const noteEnvironment = (environment: IRunscopeFixtureEnvironment, note: NameUse): void => {
  const unconfirmedKeys = Object.keys(environment).filter(
    (key) => !confirmedEnvironmentKeys.includes(key),
  );
  for (const key of unconfirmedKeys) note(`environment.field:${key}`);
  const authType = environment.auth?.auth_type;
  if (authType !== undefined && !confirmedAuthTypes.includes(authType))
    note(`auth.type:${authType}`);
  if (environment.emails !== undefined) note(`emails.notify_on:${environment.emails.notify_on}`);
  for (const integration of environment.integrations ?? [])
    note(`integration.type:${integration.integration_type}`);
};

/** Every name the fixtures use that raw 10 and raw 11 do not confirm, with the buckets that use it. */
const usedUnconfirmedNames = (): Map<string, Set<string>> => {
  const used = new Map<string, Set<string>>();
  for (const bucket of buckets) {
    const note: NameUse = (name) => {
      used.set(name, (used.get(name) ?? new Set<string>()).add(bucket));
    };
    for (const step of stepsOf(bucket)) noteStep(step, note);
    for (const environment of environmentsOf(bucket)) noteEnvironment(environment, note);
  }
  return used;
};

describe('Runscope fixtures (F48 task 909)', () => {
  it('covers every step type, source, comparison and extraction source of the mapping page', () => {
    const required = requiredFromMapping();
    const steps = stepsOf('coverage-bucket');
    const assertions = steps.flatMap((step) => step.assertions ?? []);
    const extractions = steps.flatMap((step) => step.variables ?? []);

    expect(required.stepTypes).toHaveLength(9);
    expect(required.sources).toHaveLength(7);
    expect(required.comparisons).toHaveLength(15);
    expect(required.extractions).toHaveLength(3);
    expect(
      required.stepTypes.filter((type) => !steps.some((step) => step.step_type === type)),
    ).toEqual([]);
    expect(
      required.sources.filter((source) => !assertions.some((item) => item.source === source)),
    ).toEqual([]);
    expect(
      required.comparisons.filter((name) => !assertions.some((item) => item.comparison === name)),
    ).toEqual([]);
    expect(
      required.extractions.filter((source) => !extractions.some((item) => item.source === source)),
    ).toEqual([]);
  });

  it('covers the auth kinds, flags, schedules and script library of the coverage bucket', () => {
    const authTypes = stepsOf('coverage-bucket').map((step) => step.auth?.auth_type);
    const environments = environmentsOf('coverage-bucket');
    const schedules = readJson<IRunscopeFixtureSchedule[]>('coverage-bucket', 'schedules.json');
    const environmentKeys = environments.flatMap((environment) => Object.keys(environment));

    expect(
      ['basic', 'oauth1', 'oauth2', 'client_certificate'].filter(
        (type) => !authTypes.includes(type),
      ),
    ).toEqual([]);
    expect(
      [
        'stop_on_failure',
        'verify_ssl',
        'preserve_cookies',
        'script_library',
        'client_certificate',
      ].filter((key) => !environmentKeys.includes(key)),
    ).toEqual([]);
    expect(stepsOf('coverage-bucket').flatMap((step) => Object.keys(step))).toEqual(
      expect.arrayContaining(['fragment', 'skipped']),
    );
    expect(schedules.map((schedule) => schedule.interval ?? schedule.cron)).toEqual([
      '30s',
      '1m',
      '1h',
      '1w',
      '*/15 * * * *',
    ]);
  });

  it('lists every UNCONFIRMED name a fixture uses', () => {
    const assumptions = readJson<IFixtureAssumption[]>('fixture-assumptions.json');
    const byName = new Map(assumptions.map((assumption) => [assumption.name, assumption]));
    const used = usedUnconfirmedNames();

    expect(byName.size).toBe(assumptions.length);
    expect(
      assumptions.filter((assumption) => assumption.status !== AssumptionStatus.unconfirmed),
    ).toEqual([]);
    expect(assumptions.filter((assumption) => assumption.rawSection === '')).toEqual([]);
    expect([...used.keys()].filter((name) => !byName.has(name))).toEqual([]);
    for (const [name, usedBy] of used) {
      expect(byName.get(name)?.usedIn.slice().sort(), name).toEqual([...usedBy].sort());
    }
  });

  it('holds at least 30 request steps across the representative buckets', () => {
    const requestSteps = representativeBuckets
      .flatMap(stepsOf)
      .filter((step) => step.step_type === 'request');

    expect(requestSteps.length).toBeGreaterThanOrEqual(30);
    expect(testsOf('checkout-bucket')).toHaveLength(4);
    expect(stepsOf('checkout-bucket').filter((step) => step.step_type === 'request')).toHaveLength(
      30,
    );
    expect(testsOf('auth-chain-bucket')).toHaveLength(3);
    expect(testsOf('scripted-bucket')).toHaveLength(3);
  });

  it('serves every request step from its scripted-server.json and carries its sentinels', () => {
    for (const bucket of buckets) {
      const routes = readJson<IScriptedRoute[]>(bucket, 'scripted-server.json');
      const served = new Map(
        routes.map((route) => [`${route.method} ${route.path}`, route.responses.length]),
      );
      const asked = new Map<string, number>();
      for (const step of stepsOf(bucket).filter((candidate) => candidate.step_type === 'request')) {
        const key = `${step.method} ${(step.url ?? '').replace('{{baseUrl}}', '')}`;
        asked.set(key, (asked.get(key) ?? 0) + 1);
      }
      expect(served, bucket).toEqual(asked);

      const text = [
        readFileSync(join(fixturesRoot, bucket, 'tests.json'), 'utf8'),
        ...readdirSync(join(fixturesRoot, bucket, 'environments')).map((file) =>
          readFileSync(join(fixturesRoot, bucket, 'environments', file), 'utf8'),
        ),
      ].join('\n');
      const sentinels = readJson<string[]>(bucket, 'sentinels.json');
      expect(sentinels.length, bucket).toBeGreaterThan(0);
      expect(
        sentinels.filter((sentinel) => !text.includes(JSON.stringify(sentinel).slice(1, -1))),
      ).toEqual([]);
      expect(sentinels.filter((sentinel) => !sentinel.includes('SENTINEL'))).toEqual([]);
    }
  });
});
