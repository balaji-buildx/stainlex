import { createSourcePositionsModule } from '@stainlex/source-positions';
import { TypeScriptNamingService } from '@stainlex/target-typescript';

import type { IArtefactsModule } from './interfaces/i-artefacts-module.js';
import { MockSpecFileService } from './services/mock-spec-file.service.js';
import { ReadmeExampleCallService } from './services/readme-example-call.service.js';
import { ReadmeFileService } from './services/readme-file.service.js';
import { StatsFileService } from './services/stats-file.service.js';
import { TypeScriptPackageFilesService } from './services/typescript-package-files.service.js';

/**
 * Wires the artefacts package: constructs its services and hands them to the composition root.
 *
 * @returns the services that write the files beside an SDK's source. All are stateless, so one
 *   instance serves the whole run.
 * @remarks
 * Takes no collaborators: the artefacts read only the SDK model and the validated config they are
 * given at `build` time. The TypeScript naming service and the YAML source service are constructed
 * here because both are stateless: the README must case names exactly as the writer does, and the
 * mock spec is the spec's bytes parsed by the same parser that read it.
 */
export function createArtefactsModule(): IArtefactsModule {
  const { yamlSourceService } = createSourcePositionsModule();
  const typeScriptNamingService = new TypeScriptNamingService();
  const readmeExampleCallService = new ReadmeExampleCallService(typeScriptNamingService);
  const typeScriptPackageFilesService = new TypeScriptPackageFilesService();
  return {
    mockSpecFileService: new MockSpecFileService(yamlSourceService),
    readmeExampleCallService,
    readmeFileService: new ReadmeFileService(
      typeScriptNamingService,
      readmeExampleCallService,
      typeScriptPackageFilesService,
    ),
    statsFileService: new StatsFileService(),
    typeScriptPackageFilesService,
  };
}
