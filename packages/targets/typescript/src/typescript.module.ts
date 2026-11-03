import { ModelNamingService } from '@stainlex/sdk-model';

import type { ITypescriptModule } from './interfaces/i-typescript-module.js';
import type { IUnwritableShapeFinderParts } from './interfaces/i-unwritable-shape-finder-parts.js';
import { ClientClassService } from './services/client-class.service.js';
import { ClientFileService } from './services/client-file.service.js';
import { ClientShapeService } from './services/client-shape.service.js';
import { ComposedTypeService } from './services/composed-type.service.js';
import { EndpointTestFileService } from './services/endpoint-test-file.service.js';
import { MethodShapeService } from './services/method-shape.service.js';
import { LiteralTypeService } from './services/literal-type.service.js';
import { NestedTypeDeclarationService } from './services/nested-type-declaration.service.js';
import { PrettierFormatter } from './services/prettier.formatter.js';
import { ResourceFileService } from './services/resource-file.service.js';
import { ResourceIndexFileService } from './services/resource-index-file.service.js';
import { ResourceLayoutService } from './services/resource-layout.service.js';
import { ResourceMethodService } from './services/resource-method.service.js';
import { ResourceTypeDeclarationService } from './services/resource-type-declaration.service.js';
import { RuntimeFilesService } from './services/runtime-files.service.js';
import { SourceFileRendererService } from './services/source-file-renderer.service.js';
import { TestValueService } from './services/test-value.service.js';
import { TypeDeclarationService } from './services/type-declaration.service.js';
import { TypeScriptNamingService } from './services/typescript-naming.service.js';
import { TypeShapeService } from './services/type-shape.service.js';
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
  const nestedTypeDeclarationService = new NestedTypeDeclarationService(sourceFileRendererService);
  const [typeDeclarationService, testValueService, typeShapeService] = createTypeServices(
    typeScriptNamingService,
    nestedTypeDeclarationService,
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
  const typeScriptWriter = new TypeScriptWriter({
    clientFileService: new ClientFileService(
      typeScriptNamingService,
      new ClientClassService(
        typeScriptNamingService,
        typeDeclarationService,
        resourceLayoutService,
        resourceMethodService,
      ),
      sourceFileRendererService,
      resourceFileService,
    ),
    endpointTestFileService: new EndpointTestFileService(
      typeScriptNamingService,
      typeDeclarationService,
      testValueService,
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
    unwritableShapeFinderService: createUnwritableShapeFinderService(
      { resourceLayoutService, resourceTypeDeclarationService, typeDeclarationService },
      typeScriptNamingService,
      typeShapeService,
    ),
  });
  return { typeScriptWriter, prettierFormatter };
}

/**
 * Wires the type writer, the test value writer and the type shape lister around one shared literal
 * writer and one shared composed type writer, so enums and constants are written as the same literals
 * in a declaration and in a generated test, and a composition is written and refused by one rule.
 *
 * @param typeScriptNamingService - cases property names and option labels.
 * @param nestedTypeDeclarationService - declares the namespaces of nested types.
 * @returns the type declaration service, the test value service and the type shape service, in that
 *   order.
 */
function createTypeServices(
  typeScriptNamingService: TypeScriptNamingService,
  nestedTypeDeclarationService: NestedTypeDeclarationService,
): [TypeDeclarationService, TestValueService, TypeShapeService] {
  const literalTypeService = new LiteralTypeService();
  const composedTypeService = new ComposedTypeService();
  const typeDeclarationService = new TypeDeclarationService(
    typeScriptNamingService,
    nestedTypeDeclarationService,
    literalTypeService,
    composedTypeService,
  );
  return [
    typeDeclarationService,
    new TestValueService(typeScriptNamingService, literalTypeService),
    new TypeShapeService(typeDeclarationService, nestedTypeDeclarationService, composedTypeService),
  ];
}

/**
 * Wires the unwritable-shape finder with a shape lister beside each writer it shares rules with.
 *
 * @param writers - the layout, the resource type declarations and the type writer.
 * @param typeScriptNamingService - cases option and method names as the client class does.
 * @param typeShapeService - lists what a type, an object or a namespace of nested types cannot hold.
 * @returns the finder.
 */
function createUnwritableShapeFinderService(
  writers: Pick<
    IUnwritableShapeFinderParts,
    'resourceLayoutService' | 'resourceTypeDeclarationService' | 'typeDeclarationService'
  >,
  typeScriptNamingService: TypeScriptNamingService,
  typeShapeService: TypeShapeService,
): UnwritableShapeFinderService {
  const { resourceLayoutService, typeDeclarationService } = writers;
  return new UnwritableShapeFinderService({
    ...writers,
    clientShapeService: new ClientShapeService(typeScriptNamingService, resourceLayoutService),
    methodShapeService: new MethodShapeService(typeDeclarationService),
    typeShapeService,
  });
}
