import type { ISdkModel } from '@stainlex/sdk-model';
import { DiagnosticSeverity } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';

describe('PythonUnwritableShapeFinder: Python/PackageNameNotAllowed (task 432-C)', () => {
  let skeletonModel: ISdkModel;

  beforeAll(async () => {
    skeletonModel = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
  });

  it('raises Python/PackageNameNotAllowed (Error) beside the refusal of a package name, located at targets.python (task 432-C)', () => {
    const { pythonWriter } = createTestPythonModule();

    expect(
      pythonWriter.inspect({
        ...skeletonModel,
        pythonTarget: { target: 'python', packageName: 'acme-sdk' },
      }).warnings,
    ).toEqual([
      {
        code: 'Python/PackageNameNotAllowed',
        severity: DiagnosticSeverity.error,
        specPointer: null,
        description:
          'package acme-sdk: targets.python.package_name is no snake_case Python identifier, so the package is not written',
      },
    ]);
    expect(
      pythonWriter.inspect({ ...skeletonModel, pythonTarget: { target: 'python' } }).warnings,
    ).toEqual([]);
  });
});
