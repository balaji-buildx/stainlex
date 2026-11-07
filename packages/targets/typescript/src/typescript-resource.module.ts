import type { IResourceServices } from './interfaces/i-resource-services.js';
import type { TypeDeclarationService } from './services/type-declaration.service.js';
import type { TypePositionService } from './services/type-position.service.js';
import { LiteralTypeService } from './services/literal-type.service.js';
import { MethodOwnedTypeService } from './services/method-owned-type.service.js';
import { RequestEntryService } from './services/request-entry.service.js';
import { ResourceFileService } from './services/resource-file.service.js';
import { ResourceLayoutService } from './services/resource-layout.service.js';
import { ResourceMethodService } from './services/resource-method.service.js';
import { ResourceTypeDeclarationService } from './services/resource-type-declaration.service.js';
import { WebSocketFileService } from './services/web-socket-file.service.js';
import { WebhookMethodService } from './services/webhook-method.service.js';
import type { SourceFileRendererService } from './services/source-file-renderer.service.js';
import type { TypeScriptNamingService } from './services/typescript-naming.service.js';
import { MethodTypeDeclarationService } from './services/method-type-declaration.service.js';
import { StreamingMethodService } from './services/streaming-method.service.js';
import type { IDeclarationServices } from './interfaces/i-declaration-services.js';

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
export function createResourceServices(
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
    streamingMethodService: new StreamingMethodService(
      typeDeclarationService,
      typeScriptNamingService,
    ),
  });
  const { resourceTypeDeclarationService, methodOwnedTypeService } = createDeclarationServices(
    resourceLayoutService,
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
 * Wires the services that declare a file's types: the resource's, with each method's own types
 * (response, stream event and split params, F14), and the types a websocket or webhook method owns.
 *
 * @param resourceLayoutService - lists the models TypeScript writes.
 * @param typeDeclarationService - declares and writes each type.
 * @param typePositionService - builds each type's scope and lists the models a type uses.
 * @param typeScriptNamingService - names page aliases, websocket types and split params keys.
 * @returns the resource type declaration and method-owned type services.
 */
function createDeclarationServices(
  resourceLayoutService: ResourceLayoutService,
  typeDeclarationService: TypeDeclarationService,
  typePositionService: TypePositionService,
  typeScriptNamingService: TypeScriptNamingService,
): IDeclarationServices {
  const resourceTypeDeclarationService = new ResourceTypeDeclarationService({
    resourceLayoutService,
    typeDeclarationService,
    typePositionService,
    typeScriptNamingService,
    methodTypeDeclarationService: new MethodTypeDeclarationService(
      typeDeclarationService,
      typePositionService,
      typeScriptNamingService,
    ),
  });
  return {
    resourceTypeDeclarationService,
    methodOwnedTypeService: new MethodOwnedTypeService(
      resourceTypeDeclarationService,
      typeDeclarationService,
      typePositionService,
      typeScriptNamingService,
    ),
  };
}
