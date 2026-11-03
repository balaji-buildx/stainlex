import { ModelNamingService } from '@stainlex/sdk-model';

import type { ITypescriptModule } from './interfaces/i-typescript-module.js';
import type { IUnwritableShapeFinderParts } from './interfaces/i-unwritable-shape-finder-parts.js';
import { ClientClassService } from './services/client-class.service.js';
import { ClientFileService } from './services/client-file.service.js';
import { ClientShapeService } from './services/client-shape.service.js';
import { ComposedTypeService } from './services/composed-type.service.js';
import { IndexSignatureService } from './services/index-signature.service.js';
import { EndpointTestFileService } from './services/endpoint-test-file.service.js';
import { MethodShapeService } from './services/method-shape.service.js';
import { NamingOverrideService } from './services/naming-override.service.js';
import { NamingOverrideShapeService } from './services/naming-override-shape.service.js';
import { LiteralTypeService } from './services/literal-type.service.js';
import { NestedTypeDeclarationService } from './services/nested-type-declaration.service.js';
import { PageFieldService } from './services/page-field.service.js';
import { PageNavigationService } from './services/page-navigation.service.js';
import { PaginationFileService } from './services/pagination-file.service.js';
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
import { TypePositionService } from './services/type-position.service.js';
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
  const namingOverrideService = new NamingOverrideService(typeScriptNamingService);
  const sourceFileRendererService = new SourceFileRendererService();
  const nestedTypeDeclarationService = new NestedTypeDeclarationService(sourceFileRendererService);
  const [typeDeclarationService, endpointTestFileService, typeShapeService, typePositionService] =
    createTypeServices(typeScriptNamingService, nestedTypeDeclarationService);
  const prettierFormatter = new PrettierFormatter();
  const [
    resourceLayoutService,
    resourceMethodService,
    resourceTypeDeclarationService,
    resourceFileService,
  ] = createResourceServices(
    typeScriptNamingService,
    sourceFileRendererService,
    typeDeclarationService,
    typePositionService,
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
    endpointTestFileService,
    paginationFileService: createPaginationFileService(
      typeScriptNamingService,
      sourceFileRendererService,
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
      {
        resourceLayoutService,
        resourceTypeDeclarationService,
        typeDeclarationService,
        typePositionService,
      },
      typeScriptNamingService,
      typeShapeService,
    ),
    namingOverrideService,
  });
  return { typeScriptWriter, prettierFormatter };
}

/**
 * Wires the services that write the page classes (F13) around one shared field-access writer.
 *
 * @param typeScriptNamingService - names the classes and writes property keys.
 * @param sourceFileRendererService - describes the import statements.
 * @returns the pagination file service.
 */
function createPaginationFileService(
  typeScriptNamingService: TypeScriptNamingService,
  sourceFileRendererService: SourceFileRendererService,
): PaginationFileService {
  const pageNavigationService = new PageNavigationService(typeScriptNamingService);
  return new PaginationFileService(
    typeScriptNamingService,
    new PageFieldService(typeScriptNamingService, pageNavigationService),
    pageNavigationService,
    sourceFileRendererService,
  );
}

/**
 * Wires the services that write a resource's file: the layout, the method writer, the type
 * declarations and the file writer.
 *
 * @param typeScriptNamingService - cases method and file names.
 * @param sourceFileRendererService - renders the file's declarations.
 * @param typeDeclarationService - declares and writes the types.
 * @param typePositionService - builds the scope each type is written in.
 * @returns the layout, the method, the type declaration and the resource file services, in that
 *   order.
 */
function createResourceServices(
  typeScriptNamingService: TypeScriptNamingService,
  sourceFileRendererService: SourceFileRendererService,
  typeDeclarationService: TypeDeclarationService,
  typePositionService: TypePositionService,
): [
  ResourceLayoutService,
  ResourceMethodService,
  ResourceTypeDeclarationService,
  ResourceFileService,
] {
  const resourceLayoutService = new ResourceLayoutService(typeScriptNamingService);
  const resourceMethodService = new ResourceMethodService(
    typeScriptNamingService,
    typeDeclarationService,
    typePositionService,
  );
  const resourceTypeDeclarationService = new ResourceTypeDeclarationService(
    resourceLayoutService,
    typeDeclarationService,
    typePositionService,
  );
  return [
    resourceLayoutService,
    resourceMethodService,
    resourceTypeDeclarationService,
    new ResourceFileService(
      resourceLayoutService,
      resourceTypeDeclarationService,
      resourceMethodService,
      sourceFileRendererService,
    ),
  ];
}

/**
 * Wires the type writer, the endpoint test writer (through its test value writer) and the type
 * shape lister around one shared literal writer, one shared composed type writer and one shared
 * type position service, so enums and constants are written as the same literals in a declaration
 * and in a generated test, a composition is written and refused by one rule, and a model is written
 * as its params model in every request position by one rule.
 *
 * @param typeScriptNamingService - cases property names and option labels.
 * @param nestedTypeDeclarationService - declares the namespaces of nested types.
 * @returns the type declaration service, the endpoint test file service, the type shape service and
 *   the type position service, in that order.
 */
function createTypeServices(
  typeScriptNamingService: TypeScriptNamingService,
  nestedTypeDeclarationService: NestedTypeDeclarationService,
): [TypeDeclarationService, EndpointTestFileService, TypeShapeService, TypePositionService] {
  const literalTypeService = new LiteralTypeService();
  const typePositionService = new TypePositionService();
  const indexSignatureService = new IndexSignatureService();
  const composedTypeService = new ComposedTypeService(typePositionService, indexSignatureService);
  const typeDeclarationService = new TypeDeclarationService({
    typeScriptNamingService,
    nestedTypeDeclarationService,
    literalTypeService,
    composedTypeService,
    indexSignatureService,
    typePositionService,
  });
  return [
    typeDeclarationService,
    new EndpointTestFileService(
      typeScriptNamingService,
      typeDeclarationService,
      new TestValueService(typeScriptNamingService, literalTypeService, typePositionService),
      typePositionService,
    ),
    new TypeShapeService(
      typeDeclarationService,
      nestedTypeDeclarationService,
      composedTypeService,
      typePositionService,
    ),
    typePositionService,
  ];
}

/**
 * Wires the unwritable-shape finder with a shape lister beside each writer it shares rules with.
 *
 * @param writers - the layout, the resource type declarations, the type writer and the type position
 *   service.
 * @param typeScriptNamingService - cases option and method names as the client class does.
 * @param typeShapeService - lists what a type, an object or a namespace of nested types cannot hold.
 * @returns the finder.
 */
function createUnwritableShapeFinderService(
  writers: Pick<
    IUnwritableShapeFinderParts,
    | 'resourceLayoutService'
    | 'resourceTypeDeclarationService'
    | 'typeDeclarationService'
    | 'typePositionService'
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
    namingOverrideShapeService: new NamingOverrideShapeService(),
  });
}
