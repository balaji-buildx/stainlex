import type { IGoTargetModel } from '@stainlex/sdk-model';
import { GoModulePathConflictException, UnwritableSdkModelException } from '@stainlex/writer-kit';

import {
  defaultGoLanguageVersion,
  derivedModuleHost,
  goTarget,
  productionRepoPattern,
} from '../constants/go-target.constant.js';
import type { IGoModuleIdentity } from '../interfaces/i-go-module-identity.js';

/**
 * Resolves the Go module an SDK is written as: the one rule the writer, the shape finder and the
 * conformance driver share, so the driver's `require` and `replace` always name the SDK's own module.
 *
 * @remarks
 * The module path is, in order (F23, "Module path"):
 * 1. `targets.go.module_path`, which the Go docs show and the config reference does not define
 *    (UNCONFIRMED), else
 * 2. `targets.go.options.go_module_path_override`, else
 * 3. `github.com/<org>/<repo>` from `targets.go.production_repo`: the form all four observed SDKs
 *    have, with no `/vN` suffix (go-output-observed-v1, "Module and dependencies"). The documented
 *    rule that `/vN` is appended from major version 2 is UNCONFIRMED, so none is added.
 *
 * Both keys set to different values is `Go/ModulePathConflict`. The `go` directive is
 * `targets.go.options.go_language_version`, else `1.22`, on both surfaces (F23: the stainlex choice
 * for a new SDK; the Stainless default is UNCONFIRMED, and O and L declare 1.22).
 */
export class ModulePathService {
  /**
   * Resolves the module path.
   *
   * @param goTargetModel - the Go target, or `null` when `targets.go` is absent.
   * @returns the module path, or `null` when no key sets one and the production repository gives none.
   * @throws GoModulePathConflictException when `module_path` and `go_module_path_override` differ.
   */
  resolveModulePath(goTargetModel: IGoTargetModel | null): string | null {
    const modulePath = goTargetModel?.modulePath;
    const modulePathOverride = goTargetModel?.goModulePathOverride;
    if (
      modulePath !== undefined &&
      modulePathOverride !== undefined &&
      modulePath !== modulePathOverride
    ) {
      throw new GoModulePathConflictException(modulePath, modulePathOverride);
    }
    return modulePath ?? modulePathOverride ?? this.deriveFromProductionRepo(goTargetModel);
  }

  /**
   * Resolves the package name, module path and `go` directive an SDK is written with.
   *
   * @param goTargetModel - the Go target, or `null` when `targets.go` is absent.
   * @returns the module's identity.
   * @throws GoModulePathConflictException when `module_path` and `go_module_path_override` differ.
   * @throws UnwritableSdkModelException when `targets.go` is absent, or its package name or module
   *   path is missing, which `GoShapeFinderService` reports first as `Unsupported/NotYetWritten`.
   */
  requireModuleIdentity(goTargetModel: IGoTargetModel | null): IGoModuleIdentity {
    const modulePath = this.resolveModulePath(goTargetModel);
    if (goTargetModel?.packageName === undefined || modulePath === null) {
      throw new UnwritableSdkModelException(
        goTarget,
        'the Go module',
        'targets.go.package_name must be set, and one of targets.go.module_path, targets.go.options.go_module_path_override or targets.go.production_repo',
      );
    }
    return {
      packageName: goTargetModel.packageName,
      modulePath,
      goVersion: goTargetModel.goLanguageVersion ?? defaultGoLanguageVersion,
    };
  }

  /** `github.com/<org>/<repo>` from `production_repo`, or `null` when it is unset or not `org/repo`. */
  private deriveFromProductionRepo(goTargetModel: IGoTargetModel | null): string | null {
    const repository = productionRepoPattern.exec(goTargetModel?.productionRepo ?? '')?.groups;
    return repository === undefined
      ? null
      : `${derivedModuleHost}/${repository.organisation}/${repository.repository}`;
  }
}
