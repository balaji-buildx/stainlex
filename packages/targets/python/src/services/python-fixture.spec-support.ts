import { fileURLToPath } from 'node:url';

import { type ISdkModel, ModelNamingService } from '@stainlex/sdk-model';

import { createPythonModule } from '../python.module.js';
import type { IPythonModule } from '../interfaces/i-python-module.js';
import type { IPythonTypeModule } from '../interfaces/i-python-type-module.js';
import type { ITestTypesServices } from '../interfaces/i-test-types-services.js';
import type { ITypesFileParts } from '../interfaces/i-types-file-parts.js';
import { ModelFileService } from './model-file.service.js';
import { ParamsFileService } from './params-file.service.js';
import { PythonAnnotationService } from './python-annotation.service.js';
import { PythonClassService } from './python-class.service.js';
import { PythonLayoutService } from './python-layout.service.js';
import { PythonNamingService } from './python-naming.service.js';
import { RuffFormatter } from './ruff.formatter.js';
import { TypesIndexService } from './types-index.service.js';
import { TypesModuleService } from './types-module.service.js';

/** The Python skeleton's reduction of the conformance `client-core` fixture. */
export const skeletonFixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/target-python/client-core/', import.meta.url),
);

/**
 * The Python module, wired as the composition root wires it.
 *
 * @returns the writer, the formatter and the driver.
 */
export function createTestPythonModule(): IPythonModule {
  return createPythonModule(new ModelNamingService());
}

/**
 * Gives a fixture model a Python package name, which the conformance fixtures, written for
 * TypeScript, do not set.
 *
 * @param model - the SDK model.
 * @param packageName - the package name.
 * @returns the model with `targets.python.package_name` set.
 */
export function withPythonPackage(model: ISdkModel, packageName: string): ISdkModel {
  return { ...model, pythonTarget: { target: 'python', packageName } };
}

/**
 * The `types/` services, wired as the composition root wires them.
 *
 * @returns the layout, the model and params services and the index service.
 */
export function createTestTypesServices(): ITestTypesServices {
  const pythonNamingService = new PythonNamingService(new ModelNamingService());
  const pythonLayoutService = new PythonLayoutService(pythonNamingService);
  const pythonAnnotationService = new PythonAnnotationService(
    pythonLayoutService,
    pythonNamingService,
  );
  const typesModuleService = new TypesModuleService();
  const parts: ITypesFileParts = {
    pythonLayoutService,
    pythonNamingService,
    pythonAnnotationService,
    pythonClassService: new PythonClassService(pythonAnnotationService, pythonNamingService),
    typesModuleService,
  };
  return {
    pythonLayoutService,
    modelFileService: new ModelFileService(parts),
    paramsFileService: new ParamsFileService(parts),
    typesIndexService: new TypesIndexService(pythonLayoutService, typesModuleService),
  };
}

/** Formats with the writer's own ruff settings, so a snapshot is the bytes the writer writes. */
const testFormatter = new RuffFormatter();

/**
 * Formats a written `types/` module as the writer does, without the generated-file header.
 *
 * @param module - the module.
 * @returns its formatted content.
 */
export async function formatTypeModule(module: IPythonTypeModule): Promise<string> {
  const formatted = await testFormatter.format({
    path: `${module.modulePath.join('/')}.py`,
    content: module.content,
  });
  return formatted.content;
}
