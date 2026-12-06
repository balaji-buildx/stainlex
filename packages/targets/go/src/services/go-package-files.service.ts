import type { IOutputFile } from '@stainlex/writer-kit';

import { goModuleRequirements } from '../constants/go-module-requirements.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoScriptsService } from './go-scripts.service.js';

/**
 * Writes the Go repository's package files (F23, M5b task 466): `go.mod` (task 443), then the scripts
 * and the CI file (`GoScriptsService`).
 *
 * @remarks
 * No `go.sum` is written (M5 plan decision 10, no lock files): `scripts/bootstrap` runs `go mod tidy -e`,
 * which resolves it on the user's machine, as every pinned SDK's bootstrap does
 * (`O scripts/bootstrap:24@f279718`).
 */
export class GoPackageFilesService {
  /**
   * @param goScriptsService - writes the scripts and the CI file.
   */
  constructor(private readonly goScriptsService: GoScriptsService) {}

  /**
   * Writes `go.mod`, then the scripts and the CI file.
   *
   * @param context - the SDK.
   * @returns the files.
   */
  listFiles(context: IGoSdkContext): IOutputFile[] {
    return [this.buildGoModFile(context), ...this.goScriptsService.buildScriptFiles(context.model)];
  }

  /**
   * Writes `go.mod`: the module path, the `go` directive, and the runtime's requirements in two
   * blocks, direct then indirect, as H's is laid out (H:go.mod@8dd4897).
   *
   * @param context - the SDK.
   * @returns the file.
   */
  private buildGoModFile(context: IGoSdkContext): IOutputFile {
    const blocks = [false, true].map((isIndirect) =>
      goModuleRequirements
        .filter((requirement) => requirement.isIndirect === isIndirect)
        .map(({ path, version }) => `\t${path} ${version}${isIndirect ? ' // indirect' : ''}`)
        .join('\n'),
    );
    const requires = blocks.map((block) => `require (\n${block}\n)\n`).join('\n');
    return {
      path: 'go.mod',
      content: `module ${context.modulePath}\n\ngo ${context.goVersion}\n\n${requires}`,
    };
  }
}
