import type { MethodOwnedTypeService } from '../services/method-owned-type.service.js';
import type { ResourceFileService } from '../services/resource-file.service.js';
import type { ResourceLayoutService } from '../services/resource-layout.service.js';
import type { ResourceMethodService } from '../services/resource-method.service.js';
import type { ResourceTypeDeclarationService } from '../services/resource-type-declaration.service.js';
import type { WebhookMethodService } from '../services/webhook-method.service.js';
import type { WebSocketFileService } from '../services/web-socket-file.service.js';

/** The services that write a resource's file, built together around one resource layout. */
export interface IResourceServices {
  /** Lays the resources out. */
  resourceLayoutService: ResourceLayoutService;
  /** Writes each resource's methods. */
  resourceMethodService: ResourceMethodService;
  /** Declares the types a resource holds. */
  resourceTypeDeclarationService: ResourceTypeDeclarationService;
  /** Names and declares a resource's websocket and webhook types. */
  methodOwnedTypeService: MethodOwnedTypeService;
  /** Writes a resource's file. */
  resourceFileService: ResourceFileService;
  /** Writes a resource's WebSocket class files, and lists what they cannot be written with. */
  webSocketFileService: WebSocketFileService;
  /** Writes a resource's webhook-unwrap methods, and lists what they cannot be written with. */
  webhookMethodService: WebhookMethodService;
}
