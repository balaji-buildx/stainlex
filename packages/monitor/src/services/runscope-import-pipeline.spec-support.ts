import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { IClock } from '@stainlex/writer-kit';
import { stringify } from 'yaml';

import type { IImportItem } from '../interfaces/i-import-item.js';
import type { IImportReportContext } from '../interfaces/i-import-report-context.js';
import type { IMappedEnvironment } from '../interfaces/i-mapped-environment.js';
import type { IMappedTest } from '../interfaces/i-mapped-test.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IPlannedFile } from '../interfaces/i-planned-file.js';
import type { IRunscopeEnvironment } from '../interfaces/i-runscope-environment.js';
import type { IRunscopeImportRun } from '../interfaces/i-runscope-import-run.js';
import type { IRunscopeSchedule } from '../interfaces/i-runscope-schedule.js';
import type { IRunscopeTestExport } from '../interfaces/i-runscope-test-export.js';
import { CheckFileWriterService } from './check-file-writer.service.js';
import { ImportItemBuilderService } from './import-item-builder.service.js';
import { ImportSecretService } from './import-secret.service.js';
import { LiteralRewriterService } from './literal-rewriter.service.js';
import { MonitorFileRewriterService } from './monitor-file-rewriter.service.js';
import { RunscopeExportReaderService } from './runscope-export-reader.service.js';
import { RunscopeImportReportService } from './runscope-import-report.service.js';
import { environmentMapper, scheduleMapper, stepMapper } from './runscope-mapper.spec-support.js';
import { RunscopeScriptMapperService } from './runscope-script-mapper.service.js';
import { SecretShapeService } from './secret-shape.service.js';
import { TemplateParserService } from './template-parser.service.js';

/** The version the expected trees name; the real command prints the package's. */
export const pipelineVersion = '0.0.0';

const itemBuilder = new ImportItemBuilderService();
const importSecret = new ImportSecretService(
  new SecretShapeService(),
  new TemplateParserService(),
  itemBuilder,
  new MonitorFileRewriterService(new LiteralRewriterService()),
);
const scriptMapper = new RunscopeScriptMapperService(itemBuilder);

/** A test name as a file name: lower case, other characters as `-`. */
const toSlug = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '');

/** Maps one test's steps, scripts included; a step that cannot be written is left out. */
function mapSteps(test: IRunscopeTestExport, items: IImportItem[]): IMonitorStepConfig[] {
  const steps: IMonitorStepConfig[] = [];
  test.steps.forEach((step, stepIndex) => {
    const site = { testName: test.name, stepIndex, sourcePath: `/steps/${stepIndex}` };
    const mapped = stepMapper.mapStep(step, site);
    const scripts = scriptMapper.mapStepScripts(step, site);
    items.push(...mapped.items, ...scripts.items);
    if (mapped.value !== null) {
      steps.push(
        scripts.value === null ? mapped.value : { ...mapped.value, scripts: scripts.value },
      );
    }
  });
  return steps;
}

/** Maps every environment for one test, with the environment scripts' findings; the check runs in the first leaf. */
function mapEnvironments(
  test: IRunscopeTestExport,
  environments: readonly IRunscopeEnvironment[],
  items: IImportItem[],
): IMappedEnvironment[] {
  const mapped: IMappedEnvironment[] = [];
  environments.forEach((environment, index) => {
    const result = environmentMapper.mapEnvironment(environment, environments, test.name);
    const scripts = scriptMapper.mapEnvironmentScripts(environment, {
      testName: test.name,
      stepIndex: null,
      sourcePath: `/environments/${index}`,
    });
    items.push(...result.items, ...scripts.items);
    if (result.value !== null) {
      mapped.push(result.value);
    }
  });
  return mapped;
}

/** The environment a check runs in: the first one no other environment names as its parent. */
function pickEnvironment(
  mapped: readonly IMappedEnvironment[],
  environments: readonly IRunscopeEnvironment[],
): IMappedEnvironment | undefined {
  const parents = new Set(environments.map((environment) => environment.parent_environment_id));
  return mapped.find((_, index) => !parents.has(environments[index]?.id)) ?? mapped[0];
}

/** Reads the exports of one fixture bucket: its tests and environments, and its schedules when it has any. */
function readBucket(directory: string): {
  tests: IRunscopeTestExport[];
  environments: IRunscopeEnvironment[];
  schedules: IRunscopeSchedule[];
} {
  const environmentsDirectory = join(directory, 'environments');
  const paths = [
    join(directory, 'tests.json'),
    ...readdirSync(environmentsDirectory)
      .sort()
      .map((file) => join(environmentsDirectory, file)),
  ];
  const source = new RunscopeExportReaderService().read(paths);
  const schedulesPath = join(directory, 'schedules.json');
  const schedules = existsSync(schedulesPath)
    ? (JSON.parse(readFileSync(schedulesPath, 'utf8')) as IRunscopeSchedule[])
    : [];
  return { tests: source.tests, environments: source.environments, schedules };
}

/** Maps one test and moves its secrets; `secretNames` are the earlier tests' secrets, which keep their names. */
function mapTest(
  test: IRunscopeTestExport,
  environments: readonly IRunscopeEnvironment[],
  secretNames: ReadonlyMap<string, string>,
): IMappedTest {
  const items: IImportItem[] = [];
  const mapped = mapEnvironments(test, environments, items);
  const chosen = pickEnvironment(mapped, environments);
  const file: IMonitorCheckFile = {
    name: toSlug(test.name),
    ...(test.description !== undefined && { description: test.description }),
    ...(chosen !== undefined && { environment: chosen.name, ...chosen.checkSettings }),
    steps: mapSteps(test, items),
  };
  const environmentsFile: IMonitorEnvironmentsFile = {
    environments: Object.fromEntries(mapped.map((entry) => [entry.name, entry.environment])),
  };
  return { items, moved: importSecret.moveSecrets(file, environmentsFile, secretNames) };
}

/**
 * Runs one fixture bucket through the importer's stages in appendix F.1's order (read, map, scripts, secrets, emit,
 * fidelity), as `monitor import runscope` will (task 961). The secrets of one check carry over to the next, as the
 * command's do.
 *
 * @param directory - the bucket's fixture directory.
 * @param clock - the report's date.
 * @returns the files the import would write, the items and the fidelity.
 */
export function runImportPipeline(directory: string, clock: IClock): IRunscopeImportRun {
  const bucketSlug = basename(directory);
  const { tests, environments, schedules } = readBucket(directory);
  const mappedTests: IMappedTest[] = [];
  let secretNames: ReadonlyMap<string, string> = new Map();
  for (const test of tests) {
    const mappedTest = mapTest(test, environments, secretNames);
    secretNames = mappedTest.moved.secretNames;
    mappedTests.push(mappedTest);
  }
  const items = [
    ...schedules.flatMap((schedule, index) => {
      const site = { testName: 'schedules', stepIndex: null, sourcePath: `/schedules/${index}` };
      return scheduleMapper.mapSchedule(schedule, environments, site).items;
    }),
    ...mappedTests.flatMap(({ items: found, moved }) => [...found, ...moved.items]),
  ];
  const context: IImportReportContext = {
    source: `${bucketSlug}/tests.json`,
    version: pipelineVersion,
    movedSecrets: mappedTests.flatMap(({ moved }) => moved.movedSecrets),
    keptValues: mappedTests.flatMap(({ moved }) => moved.keptValues),
  };
  const reportService = new RunscopeImportReportService(clock);
  const fidelity = reportService.countFidelity(items);
  const checks = mappedTests.map(({ moved }) => moved.file).filter((file) => file.steps.length > 0);
  const lastEnvironments = mappedTests.at(-1)?.moved.environments ?? { environments: {} };
  return {
    plannedFiles: toPlannedFiles(
      bucketSlug,
      checks,
      lastEnvironments,
      reportService.toMarkdown(items, fidelity, context),
    ),
    items,
    fidelity,
    context,
  };
}

/** The check files, `environments.yml` and the report, as the importer lays them out under `--out`. */
function toPlannedFiles(
  bucketSlug: string,
  checks: readonly IMonitorCheckFile[],
  environments: IMonitorEnvironmentsFile,
  reportText: string,
): IPlannedFile[] {
  const writer = new CheckFileWriterService('.');
  const header = `Imported from Runscope bucket ${bucketSlug}`;
  return [
    ...checks.map((check) => ({
      path: `${bucketSlug}/${check.name}.monitor.yml`,
      text: writer.toYaml(check, header),
      check,
    })),
    {
      path: `${bucketSlug}/environments.yml`,
      text: `# ${header}\n${stringify(environments, { lineWidth: 0 })}`,
      check: null,
    },
    { path: 'runscope-import-report.md', text: reportText, check: null },
  ];
}
