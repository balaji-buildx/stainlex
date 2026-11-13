import type { ModelNamingService } from '@stainlex/sdk-model';

import type { IPythonModule } from './interfaces/i-python-module.js';
import type { IPythonWriterParts } from './interfaces/i-python-writer-parts.js';
import type { ITypesFileParts } from './interfaces/i-types-file-parts.js';
import { ClientConstructorService } from './services/client-constructor.service.js';
import { ClientCopyService } from './services/client-copy.service.js';
import { ClientWrapperService } from './services/client-wrapper.service.js';
import { ClientEnvironmentService } from './services/client-environment.service.js';
import { ClientFileService } from './services/client-file.service.js';
import { ModelFileService } from './services/model-file.service.js';
import { PaginationFileService } from './services/pagination-file.service.js';
import { PaginationSchemeService } from './services/pagination-scheme.service.js';
import { PackageFileService } from './services/package-file.service.js';
import { ParamsFileService } from './services/params-file.service.js';
import { PyprojectFileService } from './services/pyproject-file.service.js';
import { PythonAnnotationService } from './services/python-annotation.service.js';
import { PythonClassService } from './services/python-class.service.js';
import { PythonConformanceDriver } from './services/python.conformance-driver.js';
import { PythonLanguageProfile } from './services/python.language-profile.js';
import { PythonLayoutService } from './services/python-layout.service.js';
import { PythonNamingService } from './services/python-naming.service.js';
import { PythonSkeletonScopeService } from './services/python-skeleton-scope.service.js';
import { PythonVersionRangeService } from './services/python-version-range.service.js';
import { PythonWriter } from './services/python.writer.js';
import { RepositoryToolingFileService } from './services/repository-tooling-file.service.js';
import { ResourceFileService } from './services/resource-file.service.js';
import { ResourceMethodPartsService } from './services/resource-method-parts.service.js';
import { ResourceMethodService } from './services/resource-method.service.js';
import { ResourceStreamPartsService } from './services/resource-stream-parts.service.js';
import { ResourceWrapperService } from './services/resource-wrapper.service.js';
import { UploadBodyService } from './services/upload-body.service.js';
import { RuffFormatter } from './services/ruff.formatter.js';
import { RuntimeFilesService } from './services/runtime-files.service.js';
import { RuntimeTemplateService } from './services/runtime-template.service.js';
import { StreamingHandlerRenderService } from './services/streaming-handler-render.service.js';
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
  const paramsFileService = new ParamsFileService(typesFileParts);
  const clientEnvironmentService = new ClientEnvironmentService();
  const resourceMethodService = createResourceMethodService(typesFileParts);
  const pythonWriter = new PythonWriter(
    {
      pythonLayoutService,
      pythonSkeletonScopeService: new PythonSkeletonScopeService({
        pythonLayoutService,
        pythonNamingService,
        modelFileService,
        paramsFileService,
        resourceMethodService,
        paginationSchemeService,
      }),
      clientFileService: createClientFileService(typesFileParts, clientEnvironmentService),
      packageFileService: new PackageFileService(pythonLayoutService, clientEnvironmentService),
      ...createPyprojectFileParts(pythonLayoutService),
      resourceFileService: new ResourceFileService({
        pythonNamingService,
        pythonLayoutService,
        resourceMethodService,
        resourceWrapperService: new ResourceWrapperService(),
        typesModuleService,
      }),
      modelFileService,
      paramsFileService,
      paginationFileService,
      typesIndexService: new TypesIndexService(pythonLayoutService, typesModuleService),
      runtimeFilesService: new RuntimeFilesService(),
      runtimeTemplateService: new RuntimeTemplateService(new StreamingHandlerRenderService()),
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

/**
 * Wires the resource method writer: the method reader, its stream reader, and the writer itself.
 *
 * @param parts - the `types/` services, whose annotation, layout and naming services it shares.
 * @returns the method writer.
 */
function createResourceMethodService(parts: ITypesFileParts): ResourceMethodService {
  const { pythonAnnotationService, pythonLayoutService, pythonNamingService } = parts;
  const uploadBodyService = new UploadBodyService();
  return new ResourceMethodService(
    new ResourceMethodPartsService(
      pythonAnnotationService,
      pythonLayoutService,
      new ResourceStreamPartsService(pythonAnnotationService, pythonNamingService),
      uploadBodyService,
    ),
    uploadBodyService,
  );
}

/**
 * Wires the client writer: its constructor, `copy` and base URL writers share one environment writer.
 *
 * @param parts - the `types/` services, whose layout and naming services it shares.
 * @param clientEnvironmentService - writes the base URL's resolution and the `environment` type.
 * @returns the client writer.
 */
function createClientFileService(
  parts: ITypesFileParts,
  clientEnvironmentService: ClientEnvironmentService,
): ClientFileService {
  return new ClientFileService({
    pythonLayoutService: parts.pythonLayoutService,
    pythonNamingService: parts.pythonNamingService,
    clientConstructorService: new ClientConstructorService(clientEnvironmentService),
    clientCopyService: new ClientCopyService(clientEnvironmentService),
    clientEnvironmentService,
    clientWrapperService: new ClientWrapperService(parts.pythonNamingService),
  });
}

/**
 * Wires the writers of `pyproject.toml` and the tooling files beside it: both read the Python version
 * range through one range service.
 *
 * @param pythonLayoutService - names the package.
 * @returns the two writers.
 */
function createPyprojectFileParts(
  pythonLayoutService: PythonLayoutService,
): Pick<IPythonWriterParts, 'pyprojectFileService' | 'repositoryToolingFileService'> {
  const pythonVersionRangeService = new PythonVersionRangeService();
  return {
    pyprojectFileService: new PyprojectFileService(pythonLayoutService, pythonVersionRangeService),
    repositoryToolingFileService: new RepositoryToolingFileService(pythonVersionRangeService),
  };
}
