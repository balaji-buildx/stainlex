import type { LiteralTypeService } from '../services/literal-type.service.js';
import type { OptionTransportService } from '../services/option-transport.service.js';
import type { RequestEntryService } from '../services/request-entry.service.js';
import type { SecurityRequirementService } from '../services/security-requirement.service.js';
import type { SourceFileRendererService } from '../services/source-file-renderer.service.js';
import type { StreamingMethodService } from '../services/streaming-method.service.js';
import type { TypeDeclarationService } from '../services/type-declaration.service.js';
import type { TypePositionService } from '../services/type-position.service.js';
import type { TypeScriptNamingService } from '../services/typescript-naming.service.js';

/**
 * The services the resource method writer runs.
 *
 * @remarks
 * Grouped because they travel together and the writer's constructor would otherwise pass the
 * parameter cap.
 */
export interface IResourceMethodParts {
  /** Cases argument and method names. */
  typeScriptNamingService: TypeScriptNamingService;
  /** Writes argument and response types. */
  typeDeclarationService: TypeDeclarationService;
  /** Builds the request scope the arguments are written in. */
  typePositionService: TypePositionService;
  /** Writes the method's doc comment. */
  sourceFileRendererService: SourceFileRendererService;
  /** Writes how the params reach the request, and the path. */
  requestEntryService: RequestEntryService;
  /** Writes the media type a method asks for in `Accept` as a string literal. */
  literalTypeService: LiteralTypeService;
  /** Writes how a streaming method is called and typed, and how any response is read (F14). */
  streamingMethodService: StreamingMethodService;
  /** Writes the operation's `__security` under per-endpoint security (protocol task 43). */
  securityRequirementService: SecurityRequirementService;
  /** Writes the resource's default headers into each method's headers (M2a task 27). */
  optionTransportService: OptionTransportService;
}
