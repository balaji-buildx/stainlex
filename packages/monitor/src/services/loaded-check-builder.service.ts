import type { IParsedYaml } from '@stainlex/source-positions';

import { defaultStepTimeoutMs } from '../constants/monitor-defaults.constant.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { ILoadedSchedule } from '../interfaces/i-loaded-schedule.js';
import type { ILoadedStep } from '../interfaces/i-loaded-step.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { CheckEnvironmentNameService } from './check-environment-name.service.js';
import type { DurationParserService } from './duration-parser.service.js';

/** Builds the loaded form of a validated check file (appendix 2 §J.1). */
export class LoadedCheckBuilderService {
  /**
   * @param durationParserService - reads `schedule.every`.
   * @param checkEnvironmentNameService - lists the environment names the check reads.
   */
  constructor(
    private readonly durationParserService: DurationParserService,
    private readonly checkEnvironmentNameService: CheckEnvironmentNameService,
  ) {}

  /**
   * Builds one loaded check.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document, with no Error.
   * @returns the check with its schedule, steps (numbered from 1, labelled, with their timeouts) and env names.
   */
  build(path: string, positions: IParsedYaml, file: IMonitorCheckFile): ILoadedCheck {
    return {
      file,
      path,
      positions,
      environmentNames: this.checkEnvironmentNameService.collect(file),
      schedule: this.buildSchedule(file),
      steps: file.steps.map((config, position) => this.buildStep(file, config, position)),
    };
  }

  /**
   * Lists the environment variables an environments file reads.
   *
   * @param environments - the validated environments file, or `null` when the directory has none.
   * @returns the names without repeats, sorted.
   */
  buildEnvironmentNames(environments: IMonitorEnvironmentsFile | null): string[] {
    return this.checkEnvironmentNameService.collectFromEnvironments(environments);
  }

  private buildSchedule(file: IMonitorCheckFile): ILoadedSchedule | null {
    if (file.schedule === undefined) {
      return null;
    }
    const { every, cron } = file.schedule;
    return {
      everyMs: every === undefined ? null : this.durationParserService.parse(every),
      cron: cron ?? null,
    };
  }

  private buildStep(
    file: IMonitorCheckFile,
    config: IMonitorStepConfig,
    position: number,
  ): ILoadedStep {
    return {
      config,
      index: position + 1,
      label: this.labelOf(config),
      timeoutMs: config.timeoutMs ?? file.timeoutMs ?? defaultStepTimeoutMs,
    };
  }

  /** The step's name, else `METHOD` and the path (or URL) of a request, else the `call` name, else the pause. */
  private labelOf(config: IMonitorStepConfig): string {
    if (config.name !== undefined) {
      return config.name;
    }
    if (config.request !== undefined) {
      return `${config.request.method} ${config.request.path ?? config.request.url ?? ''}`;
    }
    return config.call ?? `pause ${config.pause ?? ''}`;
  }
}
