import { ModelNamingService } from '@stainlex/sdk-model';

import type { ITypescriptModule } from './interfaces/i-typescript-module.js';
import { ClientClassService } from './services/client-class.service.js';
import { ClientFileService } from './services/client-file.service.js';
import { EndpointTestFileService } from './services/endpoint-test-file.service.js';
import { NestedTypeDeclarationService } from './services/nested-type-declaration.service.js';
import { PrettierFormatter } from './services/prettier.formatter.js';
import { ResourceFileService } from './services/resource-file.service.js';
import { ResourceIndexFileService } from './services/resource-index-file.service.js';
import { ResourceLayoutService } from './services/resource-layout.service.js';
import { ResourceMethodService } from './services/resource-method.service.js';
import { ResourceTypeDeclarationService } from './services/resource-type-declaration.service.js';
import { RuntimeFilesService } from './services/runtime-files.service.js';
import { SourceFileRendererService } from './services/source-file-renderer.service.js';
import { TypeDeclarationService } from './services/type-declaration.service.js';
import { TypeScriptNamingService } from './services/typescript-naming.service.js';
import { TypeScriptWriter } from './services/typescript.writer.js';
import { UnwritableShapeFinderService } from './services/unwritable-shape-finder.service.js';

/**
 * Wires the target-typescript package: constructs its services and hands them to the composition
 * root.
 *
 * @returns the TypeScript writer and its formatter. Every service is stateless apart from the
 *   formatter's cached Prettier configuration, so one instance serves the whole run.
 * @remarks
 * Takes no collaborators: a target writer reads only the SDK model it is given at `write` time
 * (architecture v2, goal 2), and its runtime files and Prettier configuration ship in this package.
 */
export function createTypescriptModule(): ITypescriptModule {
  const typeScriptNamingService = new TypeScriptNamingService(new ModelNamingService());
  const sourceFileRendererService = new SourceFileRendererService();
  const typeDeclarationService = new TypeDeclarationService(
    typeScriptNamingService,
    new NestedTypeDeclarationService(sourceFileRendererService),
  );
  const prettierFormatter = new PrettierFormatter();
  const resourceLayoutService = new ResourceLayoutService(typeScriptNamingService);
  const resourceMethodService = new ResourceMethodService(
    typeScriptNamingService,
    typeDeclarationService,
  );
  const resourceTypeDeclarationService = new ResourceTypeDeclarationService(
    resourceLayoutService,
    typeDeclarationService,
  );
  const resourceFileService = new ResourceFileService(
    resourceLayoutService,
    resourceTypeDeclarationService,
    resourceMethodService,
    sourceFileRendererService,
  );
  const clientClassService = new ClientClassService(
    typeScriptNamingService,
    typeDeclarationService,
    resourceLayoutService,
    resourceMethodService,
  );
  const typeScriptWriter = new TypeScriptWriter({
    clientFileService: new ClientFileService(
      typeScriptNamingService,
      clientClassService,
      sourceFileRendererService,
      resourceFileService,
    ),
    endpointTestFileService: new EndpointTestFileService(
      typeScriptNamingService,
      typeDeclarationService,
    ),
    resourceFileService,
    resourceIndexFileService: new ResourceIndexFileService(
      resourceLayoutService,
      resourceTypeDeclarationService,
      sourceFileRendererService,
    ),
    resourceLayoutService,
    runtimeFilesService: new RuntimeFilesService(),
    sourceFileRendererService,
    formatter: prettierFormatter,
    unwritableShapeFinderService: new UnwritableShapeFinderService({
      clientClassService,
      resourceLayoutService,
      resourceMethodService,
      resourceTypeDeclarationService,
      typeDeclarationService,
    }),
  });
  return { typeScriptWriter, prettierFormatter };
}
