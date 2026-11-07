import type { ModelNamingService } from '@stainlex/sdk-model';

import type { IResourceServices } from './interfaces/i-resource-services.js';
import type { ITypeServices } from './interfaces/i-type-services.js';
import type { ITypescriptModule } from './interfaces/i-typescript-module.js';
import type { ITypeScriptWriterParts } from './interfaces/i-typescript-writer-parts.js';
import type { IUnwritableShapeFinderParts } from './interfaces/i-unwritable-shape-finder-parts.js';
import { ClientAuthHeaderService } from './services/client-auth-header.service.js';
import { ClientBaseUrlService } from './services/client-base-url.service.js';
import { ClientBaseTemplateService } from './services/client-base-template.service.js';
import { ClientClassService } from './services/client-class.service.js';
import { ClientFileService } from './services/client-file.service.js';
import { ClientMemberShapeService } from './services/client-member-shape.service.js';
import { ClientShapeService } from './services/client-shape.service.js';
import type { ComposedTypeService } from './services/composed-type.service.js';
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
import { MultipartFormatFillService } from './services/multipart-format-fill.service.js';
import { StreamingHandlerFillService } from './services/streaming-handler-fill.service.js';
import { SourceFileRendererService } from './services/source-file-renderer.service.js';
import type { TypeDeclarationService } from './services/type-declaration.service.js';
import type { TypePositionService } from './services/type-position.service.js';
import { TypeScriptNamingService } from './services/typescript-naming.service.js';
import type { TypeShapeService } from './services/type-shape.service.js';
import { TypeScriptConformanceDriver } from './services/typescript.conformance-driver.js';
import { TypeScriptWriter } from './services/typescript.writer.js';
import { UnwritableShapeFinderService } from './services/unwritable-shape-finder.service.js';
import { MethodOwnedTypeService } from './services/method-owned-type.service.js';
import { WebhookMethodService } from './services/webhook-method.service.js';
import { WebSocketFileService } from './services/web-socket-file.service.js';
import { createTypeServices } from './typescript-type.module.js';

/**
 * Wires the target-typescript package: constructs its services and hands them to the composition
 * root.
 *
 * @param modelNamingService - the model naming service the writer's TypeScript naming service
 *   wraps, so type names and the names the writer writes never disagree.
 * @returns the TypeScript writer, its formatter, its naming service and its conformance driver,
 *   which maps names with the writer's own layout and naming services. Every service is stateless
 *   apart from the formatter's cached Prettier configuration and the writer's model memos, so one
 *   instance serves the whole run.
 * @remarks
 * A target writer reads only the SDK model it is given at `write` time (architecture v2, goal 2),
 * and its runtime files and Prettier configuration ship in this package. The model naming service
 * is the composition root's single instance.
 */
export function createTypescriptModule(modelNamingService: ModelNamingService): ITypescriptModule {
  const typeScriptNamingService = new TypeScriptNamingService(modelNamingService);
  const sourceFileRendererService = new SourceFileRendererService();
  const typeServices = createTypeServices(
    typeScriptNamingService,
    new NestedTypeDeclarationService(sourceFileRendererService),
    sourceFileRendererService,
  );
  const prettierFormatter = new PrettierFormatter();
  const writerParts = createWriterParts(
    typeScriptNamingService,
    sourceFileRendererService,
    typeServices,
  );
  const typeScriptWriter = new TypeScriptWriter({ ...writerParts, formatter: prettierFormatter });
  const typeScriptConformanceDriver = new TypeScriptConformanceDriver(
    typeScriptNamingService,
    writerParts.resourceLayoutService,
    writerParts.memberExclusionService,
  );
  return {
    typeScriptWriter,
    prettierFormatter,
    typeScriptNamingService,
    typeScriptConformanceDriver,
  };
}

/**
 * Wires every service the writer is built from except its formatter: the resource services, which it
 * builds around the type services the module has already built.
 *
 * @param typeScriptNamingService - cases the names every writer service uses.
 * @param sourceFileRendererService - renders the declarations every file writer uses.
 * @param typeServices - the type declaration, endpoint test file, type shape and type position
 *   services `createTypeServices` returns.
 * @returns the writer's parts other than the formatter, which the caller supplies.
 */
function createWriterParts(
  typeScriptNamingService: TypeScriptNamingService,
  sourceFileRendererService: SourceFileRendererService,
  typeServices: ITypeServices,
): Omit<ITypeScriptWriterParts, 'formatter'> {
  const {
    typeDeclarationService,
    endpointTestFileService,
    typeShapeService,
    typePositionService,
    composedTypeService,
  } = typeServices;
  const resourceServices = createResourceServices(
    typeScriptNamingService,
    sourceFileRendererService,
    typeDeclarationService,
    typePositionService,
  );
  const {
    resourceLayoutService,
    resourceTypeDeclarationService,
    methodOwnedTypeService,
    webSocketFileService,
    webhookMethodService,
  } = resourceServices;
  return {
    ...createClientFileParts(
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
    ...createResourceFileParts(sourceFileRendererService, resourceServices),
    sourceFileRendererService,
    unwritableShapeFinderService: createUnwritableShapeFinderService(
      {
        endpointTestFileService,
        resourceLayoutService,
        resourceTypeDeclarationService,
        methodOwnedTypeService,
        typeDeclarationService,
        typePositionService,
        webSocketFileService,
        webhookMethodService,
      },
      typeScriptNamingService,
      typeShapeService,
      composedTypeService,
    ),
    namingOverrideService: new NamingOverrideService(typeScriptNamingService),
    memberExclusionService: new MemberExclusionService(),
  };
}

/**
 * Wires the writers of the resource files and of the resource index beside the layout they share.
 *
 * @param sourceFileRendererService - renders the index file's declarations.
 * @param resourceServices - the layout, method, type declaration and resource file services.
 * @returns the resource file, resource index file, resource layout and WebSocket file services.
 */
function createResourceFileParts(
  sourceFileRendererService: SourceFileRendererService,
  resourceServices: IResourceServices,
): Pick<
  ITypeScriptWriterParts,
  | 'resourceFileService'
  | 'resourceIndexFileService'
  | 'resourceLayoutService'
  | 'webSocketFileService'
> {
  const { resourceLayoutService, resourceFileService, webSocketFileService } = resourceServices;
  return {
    resourceFileService,
    webSocketFileService,
    resourceIndexFileService: new ResourceIndexFileService(
      resourceLayoutService,
      resourceServices.resourceTypeDeclarationService,
      sourceFileRendererService,
      resourceServices.methodOwnedTypeService,
    ),
    resourceLayoutService,
  };
}

/**
 * Wires the client file writer around the client class writer, which reads the resource layout and
 * writes each resource's methods on the client, and the client base template's filler around the
 * three writers that fill its slots: the client file, the client class and the auth members (D71),
 * with the runtime files service that reads the template and renames its placeholders.
 *
 * @param typeScriptNamingService - cases the client's names.
 * @param sourceFileRendererService - renders the client file's declarations and doc comments.
 * @param typeDeclarationService - declares and writes the types the client names.
 * @param resourceServices - the layout, method, type declaration and resource file services.
 * @returns the client file service, the client base template service, the runtime files service, the
 * streaming handler fill service and the multipart format fill service.
 */
function createClientFileParts(
  typeScriptNamingService: TypeScriptNamingService,
  sourceFileRendererService: SourceFileRendererService,
  typeDeclarationService: TypeDeclarationService,
  resourceServices: IResourceServices,
): Pick<
  ITypeScriptWriterParts,
  | 'clientFileService'
  | 'clientBaseTemplateService'
  | 'runtimeFilesService'
  | 'streamingHandlerFillService'
  | 'multipartFormatFillService'
> {
  const { resourceLayoutService, resourceMethodService, resourceFileService } = resourceServices;
  const clientClassService = new ClientClassService(
    typeScriptNamingService,
    typeDeclarationService,
    { resourceLayoutService, resourceMethodService, sourceFileRendererService },
  );
  const clientFileService = new ClientFileService(
    typeScriptNamingService,
    clientClassService,
    sourceFileRendererService,
    resourceFileService,
  );
  const runtimeFilesService = new RuntimeFilesService();
  const clientBaseTemplateService = new ClientBaseTemplateService(
    [
      clientFileService,
      clientClassService,
      new ClientBaseUrlService(typeScriptNamingService),
      new ClientAuthHeaderService(typeScriptNamingService, sourceFileRendererService),
    ],
    runtimeFilesService,
  );
  return {
    clientFileService,
    clientBaseTemplateService,
    runtimeFilesService,
    streamingHandlerFillService: new StreamingHandlerFillService(clientBaseTemplateService),
    multipartFormatFillService: new MultipartFormatFillService(clientBaseTemplateService),
  };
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
 * @returns the layout, the method, the type declaration, the resource file and the WebSocket file
 *   services.
 */
function createResourceServices(
  typeScriptNamingService: TypeScriptNamingService,
  sourceFileRendererService: SourceFileRendererService,
  typeDeclarationService: TypeDeclarationService,
  typePositionService: TypePositionService,
): IResourceServices {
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
    typeScriptNamingService,
  );
  const methodOwnedTypeService = new MethodOwnedTypeService(
    resourceTypeDeclarationService,
    typeDeclarationService,
    typePositionService,
    typeScriptNamingService,
  );
  const webhookMethodService = new WebhookMethodService(
    typeScriptNamingService,
    sourceFileRendererService,
    methodOwnedTypeService,
  );
  return {
    resourceLayoutService,
    resourceMethodService,
    webhookMethodService,
    resourceTypeDeclarationService,
    methodOwnedTypeService,
    resourceFileService: new ResourceFileService({
      resourceLayoutService,
      resourceTypeDeclarationService,
      methodOwnedTypeService,
      resourceMethodService,
      sourceFileRendererService,
      webhookMethodService,
    }),
    webSocketFileService: new WebSocketFileService(
      resourceLayoutService,
      typeScriptNamingService,
      sourceFileRendererService,
      methodOwnedTypeService,
    ),
  };
}

/**
 * Wires the unwritable-shape finder with a shape lister beside each writer it shares rules with.
 *
 * @param writers - the layout, the resource type declarations, the type writer, the type position
 *   service and the WebSocket file writer.
 * @param typeScriptNamingService - cases option and method names as the client class does.
 * @param typeShapeService - lists what a type, an object or a namespace of nested types cannot hold.
 * @param composedTypeService - decides what a composed path parameter is.
 * @returns the finder.
 */
function createUnwritableShapeFinderService(
  writers: Pick<
    IUnwritableShapeFinderParts,
    | 'endpointTestFileService'
    | 'resourceLayoutService'
    | 'resourceTypeDeclarationService'
    | 'methodOwnedTypeService'
    | 'typeDeclarationService'
    | 'typePositionService'
    | 'webSocketFileService'
    | 'webhookMethodService'
  >,
  typeScriptNamingService: TypeScriptNamingService,
  typeShapeService: TypeShapeService,
  composedTypeService: ComposedTypeService,
): UnwritableShapeFinderService {
  const { resourceLayoutService, typeDeclarationService } = writers;
  return new UnwritableShapeFinderService({
    ...writers,
    clientShapeService: new ClientShapeService(
      typeScriptNamingService,
      resourceLayoutService,
      new ClientMemberShapeService(typeScriptNamingService, resourceLayoutService),
    ),
    methodShapeService: new MethodShapeService(
      typeDeclarationService,
      typeScriptNamingService,
      new PathParameterShapeService(composedTypeService),
    ),
    typeShapeService,
    namingOverrideShapeService: new NamingOverrideShapeService(),
  });
}
