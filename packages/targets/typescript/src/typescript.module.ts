import { ModelNamingService } from '@stainlex/sdk-model';

import type { ITestValueParts } from './interfaces/i-test-value-parts.js';
import type { ITypescriptModule } from './interfaces/i-typescript-module.js';
import type { IUnwritableShapeFinderParts } from './interfaces/i-unwritable-shape-finder-parts.js';
import { ClientAuthHeaderService } from './services/client-auth-header.service.js';
import { ClientClassService } from './services/client-class.service.js';
import { ClientFileService } from './services/client-file.service.js';
import { ClientShapeService } from './services/client-shape.service.js';
import { ComposedTypeService } from './services/composed-type.service.js';
import { IndexSignatureService } from './services/index-signature.service.js';
import { EndpointTestFileService } from './services/endpoint-test-file.service.js';
import { MemberExclusionService } from './services/member-exclusion.service.js';
import { MethodShapeService } from './services/method-shape.service.js';
import { NamingOverrideService } from './services/naming-override.service.js';
import { NamingOverrideShapeService } from './services/naming-override-shape.service.js';
import { LiteralTypeService } from './services/literal-type.service.js';
import { NestedTypeDeclarationService } from './services/nested-type-declaration.service.js';
import { PageFieldService } from './services/page-field.service.js';
import { PageNavigationService } from './services/page-navigation.service.js';
import { PaginationFileService } from './services/pagination-file.service.js';
import { PathParameterShapeService } from './services/path-parameter-shape.service.js';
import { PrettierFormatter } from './services/prettier.formatter.js';
import { RequestEntryService } from './services/request-entry.service.js';
import { ResourceFileService } from './services/resource-file.service.js';
import { ResourceIndexFileService } from './services/resource-index-file.service.js';
import { ResourceLayoutService } from './services/resource-layout.service.js';
import { ResourceMethodService } from './services/resource-method.service.js';
import { ResourceTypeDeclarationService } from './services/resource-type-declaration.service.js';
import { RuntimeFilesService } from './services/runtime-files.service.js';
import { PatternCharacterService } from './services/pattern-character.service.js';
import { PatternValueService } from './services/pattern-value.service.js';
import { ScalarCompositionService } from './services/scalar-composition.service.js';
import { ScalarValueService } from './services/scalar-value.service.js';
import { SourceFileRendererService } from './services/source-file-renderer.service.js';
import { TestValueObjectService } from './services/test-value-object.service.js';
import { TestValueOmissionService } from './services/test-value-omission.service.js';
import { TestValueVariantService } from './services/test-value-variant.service.js';
import { TestValueEntryService } from './services/test-value-entry.service.js';
import { TestValueMatchService } from './services/test-value-match.service.js';
import { ScalarMatchService } from './services/scalar-match.service.js';
import { TestValueCandidateService } from './services/test-value-candidate.service.js';
import { TestValueService } from './services/test-value.service.js';
import { TestValueFindingService } from './services/test-value-finding.service.js';
import { FieldSelectionService } from './services/field-selection.service.js';
import { ObjectVariantService } from './services/object-variant.service.js';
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
  const sourceFileRendererService = new SourceFileRendererService();
  const [typeDeclarationService, endpointTestFileService, typeShapeService, typePositionService] =
    createTypeServices(
      typeScriptNamingService,
      new NestedTypeDeclarationService(sourceFileRendererService),
      sourceFileRendererService,
    );
  const prettierFormatter = new PrettierFormatter();
  const resourceServices = createResourceServices(
    typeScriptNamingService,
    sourceFileRendererService,
    typeDeclarationService,
    typePositionService,
  );
  const [resourceLayoutService, , resourceTypeDeclarationService, resourceFileService] =
    resourceServices;
  const typeScriptWriter = new TypeScriptWriter({
    clientFileService: createClientFileService(
      typeScriptNamingService,
      sourceFileRendererService,
      typeDeclarationService,
      resourceServices,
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
        endpointTestFileService,
        resourceLayoutService,
        resourceTypeDeclarationService,
        typeDeclarationService,
        typePositionService,
      },
      typeScriptNamingService,
      typeShapeService,
    ),
    namingOverrideService: new NamingOverrideService(typeScriptNamingService),
    memberExclusionService: new MemberExclusionService(),
  });
  return { typeScriptWriter, prettierFormatter };
}

/**
 * Wires the client file writer around the client class writer, which reads the resource layout and
 * writes each resource's methods on the client.
 *
 * @param typeScriptNamingService - cases the client's names.
 * @param sourceFileRendererService - renders the client file's declarations.
 * @param typeDeclarationService - declares and writes the types the client names.
 * @param resourceServices - the layout, method, type declaration and resource file services, in
 *   the order `createResourceServices` returns them.
 * @returns the client file service.
 */
function createClientFileService(
  typeScriptNamingService: TypeScriptNamingService,
  sourceFileRendererService: SourceFileRendererService,
  typeDeclarationService: TypeDeclarationService,
  resourceServices: [
    ResourceLayoutService,
    ResourceMethodService,
    ResourceTypeDeclarationService,
    ResourceFileService,
  ],
): ClientFileService {
  const [resourceLayoutService, resourceMethodService, , resourceFileService] = resourceServices;
  return new ClientFileService(
    typeScriptNamingService,
    new ClientClassService(typeScriptNamingService, typeDeclarationService, {
      resourceLayoutService,
      resourceMethodService,
      clientAuthHeaderService: new ClientAuthHeaderService(typeScriptNamingService),
    }),
    sourceFileRendererService,
    resourceFileService,
  );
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
  const resourceMethodService = new ResourceMethodService({
    typeScriptNamingService,
    typeDeclarationService,
    typePositionService,
    sourceFileRendererService,
    requestEntryService: new RequestEntryService(typeScriptNamingService, typeDeclarationService),
    literalTypeService: new LiteralTypeService(),
  });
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
 * @param sourceFileRendererService - writes the doc comments of models and properties.
 * @returns the type declaration service, the endpoint test file service, the type shape service and
 *   the type position service, in that order.
 */
function createTypeServices(
  typeScriptNamingService: TypeScriptNamingService,
  nestedTypeDeclarationService: NestedTypeDeclarationService,
  sourceFileRendererService: SourceFileRendererService,
): [TypeDeclarationService, EndpointTestFileService, TypeShapeService, TypePositionService] {
  const literalTypeService = new LiteralTypeService();
  const typePositionService = new TypePositionService();
  const indexSignatureService = new IndexSignatureService();
  const composedTypeService = new ComposedTypeService(
    typePositionService,
    indexSignatureService,
    new ScalarCompositionService(),
  );
  const typeDeclarationService = new TypeDeclarationService({
    typeScriptNamingService,
    nestedTypeDeclarationService,
    literalTypeService,
    composedTypeService,
    indexSignatureService,
    typePositionService,
    sourceFileRendererService,
  });
  const patternValueService = new PatternValueService(new PatternCharacterService());
  const scalarValueService = new ScalarValueService(literalTypeService, patternValueService);
  const testValueFindingService = new TestValueFindingService();
  const testValueOmissionService = new TestValueOmissionService();
  const testValueParts: ITestValueParts = {
    typeScriptNamingService,
    scalarValueService,
    typePositionService,
    composedTypeService,
    testValueFindingService,
    fieldSelectionService: new FieldSelectionService(),
    objectVariantService: new ObjectVariantService(),
    testValueEntryService: new TestValueEntryService(testValueFindingService),
    testValueVariantService: new TestValueVariantService(
      new TestValueMatchService(typePositionService, new ScalarMatchService(patternValueService)),
      new TestValueCandidateService(scalarValueService, typePositionService),
      testValueOmissionService,
    ),
    testValueOmissionService,
  };
  return [
    typeDeclarationService,
    new EndpointTestFileService(
      typeScriptNamingService,
      testValueFindingService,
      new TestValueService(testValueParts, new TestValueObjectService(testValueParts)),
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
    | 'endpointTestFileService'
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
    methodShapeService: new MethodShapeService(
      typeDeclarationService,
      typeScriptNamingService,
      new PathParameterShapeService(),
    ),
    typeShapeService,
    namingOverrideShapeService: new NamingOverrideShapeService(),
  });
}
