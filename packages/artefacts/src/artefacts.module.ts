import { SpecPointerService } from '@stainlex/openapi';
import { ModelNamingService } from '@stainlex/sdk-model';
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
 * given at `build` time. The TypeScript naming service is constructed here because it is
 * stateless and the README must case names exactly as the writer does.
 */
export function createArtefactsModule(): IArtefactsModule {
  const typeScriptNamingService = new TypeScriptNamingService(new ModelNamingService());
  const readmeExampleCallService = new ReadmeExampleCallService(typeScriptNamingService);
  const typeScriptPackageFilesService = new TypeScriptPackageFilesService();
  return {
    mockSpecFileService: new MockSpecFileService(new SpecPointerService()),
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
