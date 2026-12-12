import type { IApiModelLoader } from '../interfaces/i-api-model-loader.js';
import type { IApiModelSnapshot } from '../interfaces/i-api-model-snapshot.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IMonitorBuildSource } from '../interfaces/i-monitor-build-source.js';
import { ApiModelSnapshotService } from './api-model-snapshot.service.js';

/**
 * Serves the API model a bundle carries (F48, appendix B.2), for runners that have no OpenAPI loader.
 *
 * @remarks
 * It ignores the build source: a bundled run has no directory to start from. It uses no Node built-in, so it runs on
 * Workers.
 */
export class BundledApiModelLoader implements IApiModelLoader {
  private readonly apiModel: IMonitorApiModel;

  /**
   * @param snapshot - the decoded snapshot the bundle holds.
   */
  constructor(snapshot: IApiModelSnapshot) {
    this.apiModel = new ApiModelSnapshotService().fromSnapshot(snapshot);
  }

  /**
   * Returns the decoded model, whatever the source.
   *
   * @param _source - ignored.
   * @returns the model and spec the snapshot held.
   */
  load(_source: IMonitorBuildSource): Promise<IMonitorApiModel | null> {
    return Promise.resolve(this.apiModel);
  }
}
