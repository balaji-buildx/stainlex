import type { SpecPointerService } from '@stainlex/openapi';
import type { ILanguageProfile } from '@stainlex/writer-kit';

import type { IArtefactsModule } from './interfaces/i-artefacts-module.js';
import { ApiMdFileService } from './services/api-md-file.service.js';
import { ApiMdMethodLineService } from './services/api-md-method-line.service.js';
import { LicenseFileService } from './services/license-file.service.js';
import { MigrationFileService } from './services/migration-file.service.js';
import { MockSpecFileService } from './services/mock-spec-file.service.js';
import { OrganisationFilesService } from './services/organisation-files.service.js';
import { ReadmeBlockUnitService } from './services/readme-block-unit.service.js';
import { ReadmeAdvancedSectionService } from './services/readme-advanced-section.service.js';
import { ReadmeExampleCallService } from './services/readme-example-call.service.js';
import { ReadmeFileService } from './services/readme-file.service.js';
import { ReadmeSectionService } from './services/readme-section.service.js';
import { ReadmeSnippetService } from './services/readme-snippet.service.js';
import { ReadmeStreamingUploadSectionService } from './services/readme-streaming-upload-section.service.js';
import { StatsFileService } from './services/stats-file.service.js';
import { TypeScriptExportsMapService } from './services/typescript-exports-map.service.js';
import { TypeScriptPackageFilesService } from './services/typescript-package-files.service.js';

/**
 * Wires the artefacts package: constructs its services and hands them to the composition root.
 *
 * @param languageProfile - the writer's language profile, so the README, `api.md` and the package
 *   files name, quote, stream, lay out and comment exactly as the writer does.
 * @param specPointerService - reads the pointers the mock spec file follows.
 * @returns the services that write the files beside an SDK's source. All are stateless, so one
 *   instance serves the whole run.
 * @remarks
 * The artefacts read only the SDK model and the validated config they are given at `build` time.
 * The language profile and the pointer service are the composition root's single instances.
 */
export function createArtefactsModule(
  languageProfile: ILanguageProfile,
  specPointerService: SpecPointerService,
): IArtefactsModule {
  const readmeExampleCallService = new ReadmeExampleCallService(languageProfile);
  const readmeSnippetService = new ReadmeSnippetService(languageProfile);
  const typeScriptPackageFilesService = new TypeScriptPackageFilesService(
    languageProfile,
    new TypeScriptExportsMapService(),
  );
  // api.md: reads the writer's own layout, so its links and names match the files written.
  const apiMdFileService = new ApiMdFileService(
    languageProfile,
    new ApiMdMethodLineService(languageProfile),
  );
  return {
    apiMdFileService,
    licenseFileService: new LicenseFileService(),
    migrationFileService: new MigrationFileService(typeScriptPackageFilesService),
    mockSpecFileService: new MockSpecFileService(specPointerService),
    organisationFilesService: new OrganisationFilesService(),
    readmeBlockUnitService: new ReadmeBlockUnitService(typeScriptPackageFilesService),
    readmeExampleCallService,
    readmeFileService: new ReadmeFileService(
      readmeExampleCallService,
      {
        core: new ReadmeSectionService(readmeSnippetService, readmeExampleCallService),
        streamingUpload: new ReadmeStreamingUploadSectionService(
          readmeSnippetService,
          readmeExampleCallService,
          languageProfile,
        ),
        advanced: new ReadmeAdvancedSectionService(readmeSnippetService),
      },
      typeScriptPackageFilesService,
    ),
    statsFileService: new StatsFileService(),
    typeScriptPackageFilesService,
  };
}
