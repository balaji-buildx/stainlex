import type { ISdkModel } from '@stainlex/sdk-model';

import { MissingPackageNameException } from '../exceptions/missing-package-name.exception.js';

/**
 * Reads the package name the config gives a target, which every file naming the package needs: the
 * README's install line, `MIGRATION.md`, a target's package manifest.
 *
 * @param model - the SDK model.
 * @param target - the target, e.g. `typescript`.
 * @returns the target's entry of `targetPackages`, from `targets.<target>.package_name`.
 * @throws MissingPackageNameException when it is absent.
 */
export function requirePackageName(model: ISdkModel, target: string): string {
  const packageName = model.targetPackages.find(
    (targetPackage) => targetPackage.target === target,
  )?.packageName;
  if (packageName === undefined) {
    throw new MissingPackageNameException(target);
  }
  return packageName;
}
