import type { IConfigModule } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import type { BuildInputService } from '../services/build-input.service.js';
import type { WorkspaceRelativePathService } from '../services/workspace-relative-path.service.js';

/**
 * The collaborators of `BuildSourceService`, grouped so the constructor stays within the parameter
 * cap.
 */
export interface IBuildSourceParts {
  /** Discovery, loading, validation, editions and the unhonoured-key report. */
  configModule: IConfigModule;
  /** The spec loader. */
  openapiModule: IOpenapiModule;
  /** Builds the path scope of the workspace once it is discovered. */
  workspaceRelativePathService: WorkspaceRelativePathService;
  /** Records the files a run reads, for `lint --watch`. */
  buildInputService: BuildInputService;
  /** Stainlex's version, which a workspace's `generator_version` pin is checked against (F3). */
  generatorVersion: string;
  /**
   * The targets of the shipped writers, which set the severity of an unhonoured key (F2). A preview
   * writer's target is not one, unless a run names it (`IBuildRequest.previewTargets`, ON-22).
   */
  shippedTargets: readonly string[];
  /** The targets of the preview writers, built only by a run that names them (ON-22). */
  previewTargets: readonly string[];
  /**
   * Each shipped writer's reserved type names (`ITargetWriter.reservedTypeNames`), by target, so
   * the SDK model is built against those of the targets that will be generated (D46).
   */
  reservedTypeNamesByTarget: ReadonlyMap<string, readonly string[]>;
}
