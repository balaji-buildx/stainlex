import { ModelNamingService } from '@stainlex/sdk-model';
import { createTypescriptModule } from '@stainlex/target-typescript';
import { describe, expect, it } from 'vitest';

import { releaseDependencyNames } from '../apps/cli/src/constants/release-package.constant.ts';
import { checkToolchainPackages } from './lib/toolchain-packages.mjs';

// Release 0.1, task 1104 fix round 1 (I-1): one declaration of the packages stainlex installs beside it.
describe('toolchain-packages', () => {
  it('installs every package the TypeScript conformance driver links, beside the published CLI', () => {
    const { typeScriptConformanceDriver } = createTypescriptModule(new ModelNamingService());

    expect(typeScriptConformanceDriver.installedPackageNames.length).toBeGreaterThan(0);
    expect(
      typeScriptConformanceDriver.installedPackageNames.filter(
        (name) => !releaseDependencyNames.includes(name),
      ),
    ).toEqual([]);
  });

  it('derives the release dependencies from the one toolchain list, never a copy', () => {
    expect(releaseDependencyNames.every((name) => checkToolchainPackages.includes(name))).toBe(
      true,
    );
    expect(new Set(releaseDependencyNames).size).toBe(releaseDependencyNames.length);
  });
});
