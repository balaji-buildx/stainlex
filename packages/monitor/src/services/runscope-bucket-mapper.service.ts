import type { IImportItem } from '../interfaces/i-import-item.js';
import type { IImportSite } from '../interfaces/i-import-site.js';
import type { IMappedBucket } from '../interfaces/i-mapped-bucket.js';
import type { IMappedBucketEnvironment } from '../interfaces/i-mapped-bucket-environment.js';
import type { IMappedBucketSchedule } from '../interfaces/i-mapped-bucket-schedule.js';
import type { IRunscopeEnvironment } from '../interfaces/i-runscope-environment.js';
import type { IRunscopeImportSource } from '../interfaces/i-runscope-import-source.js';
import type { IRunscopeTestExport } from '../interfaces/i-runscope-test-export.js';
import type { IRunscopeUnknownField } from '../interfaces/i-runscope-unknown-field.js';
import type { ImportItemBuilderService } from './import-item-builder.service.js';
import { toSlug } from './runscope-check-assembler.service.js';
import type { RunscopeEnvironmentMapperService } from './runscope-environment-mapper.service.js';
import type { RunscopeScheduleMapperService } from './runscope-schedule-mapper.service.js';
import type { RunscopeScriptMapperService } from './runscope-script-mapper.service.js';

/** The test name of the findings about environments, which belong to no one test. */
const environmentsTestName = 'environments';

/** The test name of the findings about a schedule read from a file, which belongs to no one test. */
const schedulesTestName = 'schedules';

/**
 * Maps what every check of a Runscope import shares, once per import (F48 task 961, mapping page sections 5, 6 and
 * 8): the environments with their scripts, the schedules, and a finding per key the importer does not read.
 *
 * @remarks
 * Mapping these once, not once per test, keeps their findings and their moved secrets from repeating per check.
 */
export class RunscopeBucketMapperService {
  /**
   * @param itemBuilder - builds the findings of this service.
   * @param environmentMapper - maps each environment (sections 5, 7 and 9).
   * @param scheduleMapper - maps each schedule (section 8).
   * @param scriptMapper - maps each environment's scripts (section 6).
   */
  constructor(
    private readonly itemBuilder: ImportItemBuilderService,
    private readonly environmentMapper: RunscopeEnvironmentMapperService,
    private readonly scheduleMapper: RunscopeScheduleMapperService,
    private readonly scriptMapper: RunscopeScriptMapperService,
  ) {}

  /**
   * Maps the environments and schedules of an import source and reports its unknown keys.
   *
   * @param source - what was read from files or pulled.
   * @returns the environments that can be filed under a name, the schedules that can be written, and every finding:
   *   unknown keys first, then the environments', then the schedules'.
   */
  mapBucket(source: IRunscopeImportSource): IMappedBucket {
    const items = source.unknownFields.map((field) => this.reportUnknownField(field));
    const environments = source.environments.flatMap((environment, index) =>
      this.mapEnvironment(environment, source.environments, index, items),
    );
    const schedules = source.schedules.flatMap((entry, index) => {
      const sourcePath = `/schedules/${index}`;
      const site: IImportSite = {
        testName: entry.test === null ? schedulesTestName : toSlug(entry.test.name),
        stepIndex: null,
        sourcePath,
      };
      const mapped = this.scheduleMapper.mapSchedule(entry.schedule, source.environments, site);
      items.push(...mapped.items);
      return mapped.value === null ? [] : [{ test: entry.test, mapped: mapped.value, sourcePath }];
    });
    return { environments, schedules, items };
  }

  /**
   * Picks a test's schedule (mapping page section 8): the first that can be written of those that belong to the test,
   * its own or a file's, in source order. A check has one schedule.
   *
   * @param test - the test.
   * @param schedules - the import's schedules that can be written.
   * @returns the schedule, or `null` when the test has none.
   */
  pickSchedule(
    test: IRunscopeTestExport,
    schedules: readonly IMappedBucketSchedule[],
  ): IMappedBucketSchedule | null {
    return schedules.find((schedule) => schedule.test === null || schedule.test === test) ?? null;
  }

  /**
   * Reports each schedule no check took: Runscope runs a test on up to ten schedules (raw 10 section 1.2), a check has
   * one.
   *
   * @param schedules - the import's schedules that can be written.
   * @param used - the schedules a check took.
   * @returns one `manual` finding per schedule left out.
   */
  reportUnusedSchedules(
    schedules: readonly IMappedBucketSchedule[],
    used: ReadonlySet<IMappedBucketSchedule>,
  ): IImportItem[] {
    return schedules
      .filter((schedule) => !used.has(schedule))
      .map((schedule) =>
        this.itemBuilder.manual(
          {
            testName: schedule.test === null ? schedulesTestName : toSlug(schedule.test.name),
            stepIndex: null,
            sourcePath: schedule.sourcePath,
          },
          'The schedule is not written: a check takes one schedule, and an earlier one was taken.',
          'Copy the check file with this schedule, or drop the schedule.',
        ),
      );
  }

  /**
   * Maps one environment, its initial script apart from its request scripts.
   *
   * @remarks
   * The script mapper reads `script` with the pre-request scripts as one `before`; it is given the environment twice,
   * once with only `script` and once without it, so the initial script can run once and the others per request.
   *
   * @param environment - the environment.
   * @param environments - every environment of the source, where its parent is looked up.
   * @param index - its place in the source.
   * @param items - receives its findings.
   * @returns the mapped environment, or nothing when it has neither a name nor an id.
   */
  private mapEnvironment(
    environment: IRunscopeEnvironment,
    environments: readonly IRunscopeEnvironment[],
    index: number,
    items: IImportItem[],
  ): IMappedBucketEnvironment[] {
    const site: IImportSite = {
      testName: environmentsTestName,
      stepIndex: null,
      sourcePath: `/environments/${index}`,
    };
    const mapped = this.environmentMapper.mapEnvironment(
      environment,
      environments,
      environmentsTestName,
    );
    const initial = this.scriptMapper.mapEnvironmentScripts(
      { initial_variables: {}, script: environment.script },
      site,
    );
    const requestScripts = this.scriptMapper.mapEnvironmentScripts(
      { ...environment, script: undefined },
      site,
    );
    items.push(...mapped.items, ...initial.items, ...requestScripts.items);
    if (mapped.value === null) {
      return [];
    }
    return [
      {
        source: environment,
        mapped: mapped.value,
        initialScript: initial.value?.before ?? null,
        requestScripts: requestScripts.value,
      },
    ];
  }

  /**
   * @param field - a key the reader found that the interfaces do not list.
   * @returns the `manual` finding that names it and where it was read.
   */
  private reportUnknownField(field: IRunscopeUnknownField): IImportItem {
    return this.itemBuilder.manual(
      { testName: '', stepIndex: null, sourcePath: field.pointer },
      `The key is not one the importer reads (in ${field.source}), so it was not imported.`,
      'Check whether the test depends on it, and add it to the check file by hand.',
    );
  }
}
