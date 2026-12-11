import type { IMonitorApiModel } from './i-monitor-api-model.js';
import type { IMonitorBuildSource } from './i-monitor-build-source.js';

/**
 * Loads the SDK model and the raw spec the monitor reads (F48, design §3.3, appendix D.2).
 *
 * @remarks
 * Core binds it to a wrapper of `BuildService.inspectModel`, mapping the source to its build request. The monitor
 * cannot import core, so it names the inputs with its own {@link IMonitorBuildSource}.
 */
export interface IApiModelLoader {
  /**
   * Builds the SDK model up to its last stage, writing nothing.
   *
   * @param source - where to start, and the `--config` and `--spec` overrides.
   * @returns the model and the spec, or `null` when either could not be built (`Monitor/ApiModelUnavailable`).
   */
  load(source: IMonitorBuildSource): Promise<IMonitorApiModel | null>;
}
