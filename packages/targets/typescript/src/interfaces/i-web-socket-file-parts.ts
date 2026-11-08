import type { MethodOwnedTypeService } from '../services/method-owned-type.service.js';
import type { ResourceLayoutService } from '../services/resource-layout.service.js';
import type { SecurityRequirementService } from '../services/security-requirement.service.js';
import type { SourceFileRendererService } from '../services/source-file-renderer.service.js';
import type { TypeScriptNamingService } from '../services/typescript-naming.service.js';

/**
 * The services the WebSocket class writer runs (F14, MB-8).
 *
 * @remarks
 * Grouped because they travel together and the writer's constructor would otherwise pass the
 * parameter cap once it gained the security requirement writer.
 */
export interface IWebSocketFileParts {
  /** Places the class files and writes import specifiers. */
  resourceLayoutService: ResourceLayoutService;
  /** Names the classes and the types they use. */
  typeScriptNamingService: TypeScriptNamingService;
  /** Describes the imports and doc comments. */
  sourceFileRendererService: SourceFileRendererService;
  /**
   * Names the event and query types the resource file declares, and finds those whose name another
   * type already has.
   */
  methodOwnedTypeService: MethodOwnedTypeService;
  /** Writes the handshake's `__security`, as it writes an HTTP method's (F11). */
  securityRequirementService: SecurityRequirementService;
}
