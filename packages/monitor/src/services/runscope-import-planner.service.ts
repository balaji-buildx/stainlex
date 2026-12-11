import { stringify } from 'yaml';

import type { IImportReportContext } from '../interfaces/i-import-report-context.js';
import type { IMappedBucket } from '../interfaces/i-mapped-bucket.js';
import type { IMappedBucketSchedule } from '../interfaces/i-mapped-bucket-schedule.js';
import type { IMappedTest } from '../interfaces/i-mapped-test.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { IPlannedFile } from '../interfaces/i-planned-file.js';
import type { IRunscopeImportRun } from '../interfaces/i-runscope-import-run.js';
import type { IRunscopeImportScope } from '../interfaces/i-runscope-import-scope.js';
import type { IRunscopeImportSource } from '../interfaces/i-runscope-import-source.js';
import type { ISecretMoveOutcome } from '../interfaces/i-secret-move-outcome.js';
import type { CheckFileWriterService } from './check-file-writer.service.js';
import type { RunscopeBucketMapperService } from './runscope-bucket-mapper.service.js';
import type { RunscopeCheckAssemblerService } from './runscope-check-assembler.service.js';
import type { RunscopeImportReportService } from './runscope-import-report.service.js';

/** The report's path under `--out` (appendix F.1 step 5). */
const reportPath = 'runscope-import-report.md';

/**
 * Plans a Runscope import from what was read (F48 task 961, appendix F.1 steps 2 to 6): maps, moves secrets, renders
 * the check files, `environments.yml` and the report, and counts the fidelity. It writes nothing.
 *
 * @remarks
 * The environments and schedules are mapped once. The environments' secrets are moved first, then each check's in
 * test order, threading the moved environments and the secret names, so one value keeps one name bucket-wide and no
 * finding repeats per check. A check whose every step was left out is not written; its findings stay in the report.
 */
export class RunscopeImportPlannerService {
  /**
   * @param bucketMapper - maps the environments, schedules and unknown keys.
   * @param checkAssembler - builds each check and moves its secrets.
   * @param reportService - counts the fidelity and renders the report.
   * @param checkWriter - renders each check as YAML.
   */
  constructor(
    private readonly bucketMapper: RunscopeBucketMapperService,
    private readonly checkAssembler: RunscopeCheckAssemblerService,
    private readonly reportService: RunscopeImportReportService,
    private readonly checkWriter: CheckFileWriterService,
  ) {}

  /**
   * Plans the import.
   *
   * @param source - the tests, environments, schedules and unknown keys read.
   * @param scope - the bucket folder, the report's source line and the version.
   * @returns the planned files (checks, `environments.yml`, the report last), every finding, the fidelity and what
   *   the report names beside the findings. No secret value is in any of them.
   */
  plan(source: IRunscopeImportSource, scope: IRunscopeImportScope): IRunscopeImportRun {
    const bucket = this.bucketMapper.mapBucket(source);
    const environmentsMove = this.checkAssembler.moveEnvironmentSecrets(
      {
        environments: Object.fromEntries(
          bucket.environments.map(({ mapped }) => [mapped.name, mapped.environment]),
        ),
      },
      scope.bucketSlug,
    );
    const used = new Set<IMappedBucketSchedule>();
    const mappedTests = this.assembleChecks(source, bucket, environmentsMove, used);
    const moves = [environmentsMove, ...mappedTests.map(({ moved }) => moved)];
    const items = [
      ...bucket.items,
      ...environmentsMove.items,
      ...mappedTests.flatMap(({ items: found, moved }) => [...found, ...moved.items]),
      ...this.bucketMapper.reportUnusedSchedules(bucket.schedules, used),
    ];
    const context: IImportReportContext = {
      source: scope.source,
      version: scope.version,
      movedSecrets: moves.flatMap((moved) => moved.movedSecrets),
      keptValues: moves.flatMap((moved) => moved.keptValues),
    };
    const fidelity = this.reportService.countFidelity(items);
    const checks = mappedTests
      .map(({ moved }) => moved.file)
      .filter((file) => file.steps.length > 0);
    const plannedFiles = [
      ...this.renderFiles(
        scope.bucketSlug,
        checks,
        moves.at(-1)?.environments ?? environmentsMove.environments,
      ),
      {
        path: reportPath,
        text: this.reportService.toMarkdown(items, fidelity, context),
        check: null,
      },
    ];
    return { plannedFiles, items, fidelity, context };
  }

  /**
   * Builds each test's check in order, threading each move's outcome into the next.
   *
   * @param source - the tests.
   * @param bucket - the mapped environments and schedules.
   * @param first - the environments' move, which the first check continues from.
   * @param used - receives each schedule a check takes.
   * @returns one mapped test per test, in order.
   */
  private assembleChecks(
    source: IRunscopeImportSource,
    bucket: IMappedBucket,
    first: ISecretMoveOutcome,
    used: Set<IMappedBucketSchedule>,
  ): IMappedTest[] {
    const mappedTests: IMappedTest[] = [];
    let previous = first;
    for (const test of source.tests) {
      const schedule = this.bucketMapper.pickSchedule(test, bucket.schedules);
      if (schedule !== null) {
        used.add(schedule);
      }
      const mappedTest = this.checkAssembler.assembleCheck(
        test,
        schedule,
        bucket.environments,
        previous,
      );
      previous = mappedTest.moved;
      mappedTests.push(mappedTest);
    }
    return mappedTests;
  }

  /**
   * @param bucketSlug - the folder under `--out`.
   * @param checks - the check files with steps.
   * @param environments - the moved environments file.
   * @returns the check files and `environments.yml`, each with the import header comment.
   */
  private renderFiles(
    bucketSlug: string,
    checks: readonly IMonitorCheckFile[],
    environments: IMonitorEnvironmentsFile,
  ): IPlannedFile[] {
    const header = `Imported from Runscope bucket ${bucketSlug}`;
    return [
      ...checks.map((check) => ({
        path: `${bucketSlug}/${check.name}.monitor.yml`,
        text: this.checkWriter.toYaml(check, header),
        check,
      })),
      {
        path: `${bucketSlug}/environments.yml`,
        text: `# ${header}\n${stringify(environments, { lineWidth: 0 })}`,
        check: null,
      },
    ];
  }
}
