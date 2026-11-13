import type { ModelNamingService } from '@stainlex/sdk-model';

import type { IPythonModule } from './interfaces/i-python-module.js';
import type { ITypesFileParts } from './interfaces/i-types-file-parts.js';
import { ClientFileService } from './services/client-file.service.js';
import { ModelFileService } from './services/model-file.service.js';
import { PaginationFileService } from './services/pagination-file.service.js';
import { PaginationSchemeService } from './services/pagination-scheme.service.js';
import { PackageFileService } from './services/package-file.service.js';
import { ParamsFileService } from './services/params-file.service.js';
import { PythonAnnotationService } from './services/python-annotation.service.js';
import { PythonClassService } from './services/python-class.service.js';
import { PythonConformanceDriver } from './services/python.conformance-driver.js';
import { PythonLanguageProfile } from './services/python.language-profile.js';
import { PythonLayoutService } from './services/python-layout.service.js';
import { PythonNamingService } from './services/python-naming.service.js';
import { PythonSkeletonScopeService } from './services/python-skeleton-scope.service.js';
import { PythonWriter } from './services/python.writer.js';
import { ResourceFileService } from './services/resource-file.service.js';
import { RuffFormatter } from './services/ruff.formatter.js';
import { RuntimeFilesService } from './services/runtime-files.service.js';
import { TypesIndexService } from './services/types-index.service.js';
import { TypesModuleService } from './services/types-module.service.js';

/**
 * Wires the target-python package: constructs its services and hands them to the composition root.
 *
 * @param modelNamingService - the composition root's model naming service, which cases the class
 *   names the writer, its profile and its driver share.
 * @returns the Python writer, its formatter and its conformance driver. Every service is stateless
 *   apart from the formatter's ruff workspace, which holds only its settings, so one instance serves
 *   the whole run.
 */
export function createPythonModule(modelNamingService: ModelNamingService): IPythonModule {
  const pythonNamingService = new PythonNamingService(modelNamingService);
  const pythonLayoutService = new PythonLayoutService(pythonNamingService);
  const ruffFormatter = new RuffFormatter();
  const typesModuleService = new TypesModuleService();
  const pythonAnnotationService = new PythonAnnotationService(
    pythonLayoutService,
    pythonNamingService,
  );
  const typesFileParts: ITypesFileParts = {
    pythonLayoutService,
    pythonNamingService,
    pythonAnnotationService,
    pythonClassService: new PythonClassService(pythonAnnotationService, pythonNamingService),
    typesModuleService,
  };
  const modelFileService = new ModelFileService(typesFileParts);
  const paginationSchemeService = new PaginationSchemeService(pythonNamingService);
  const paginationFileService = new PaginationFileService(paginationSchemeService, typesFileParts);
  const pythonWriter = new PythonWriter(
    {
      pythonLayoutService,
      pythonSkeletonScopeService: new PythonSkeletonScopeService(
        pythonLayoutService,
        pythonNamingService,
        modelFileService,
        paginationSchemeService,
      ),
      clientFileService: new ClientFileService(pythonLayoutService),
      packageFileService: new PackageFileService(pythonLayoutService),
      resourceFileService: new ResourceFileService(pythonLayoutService),
      modelFileService,
      paramsFileService: new ParamsFileService(typesFileParts),
      paginationFileService,
      typesIndexService: new TypesIndexService(pythonLayoutService, typesModuleService),
      runtimeFilesService: new RuntimeFilesService(),
    },
    new PythonLanguageProfile(modelNamingService, pythonNamingService, pythonLayoutService),
    ruffFormatter,
  );
  return {
    pythonWriter,
    ruffFormatter,
    pythonConformanceDriver: new PythonConformanceDriver(pythonLayoutService),
  };
}
