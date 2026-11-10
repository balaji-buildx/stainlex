import type { ISdkModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import type { IGoModuleIdentity } from '../interfaces/i-go-module-identity.js';
import { defaultGoLanguageVersion, goTarget } from './go-target.constant.js';

/**
 * Resolves the Go module an SDK is written as: the one rule the writer and the conformance driver
 * share, so the driver's `require` and `replace` always name the SDK's own module.
 *
 * @param model - the SDK model.
 * @returns the package name, module path (the override first) and `go` directive.
 * @throws UnwritableSdkModelException when `targets.go` is absent, or its package name or module
 *   path is missing, which `GoShapeFinderService` reports first as `Unsupported/NotYetWritten`.
 */
export const requireGoModuleIdentity = (model: ISdkModel): IGoModuleIdentity => {
  const { goTarget: goTargetModel } = model;
  const modulePath = goTargetModel?.goModulePathOverride ?? goTargetModel?.modulePath;
  if (goTargetModel?.packageName === undefined || modulePath === undefined) {
    throw new UnwritableSdkModelException(
      goTarget,
      'the Go module',
      'targets.go.package_name and targets.go.options.go_module_path_override must be set',
    );
  }
  return {
    packageName: goTargetModel.packageName,
    modulePath,
    goVersion: goTargetModel.goLanguageVersion ?? defaultGoLanguageVersion,
  };
};
