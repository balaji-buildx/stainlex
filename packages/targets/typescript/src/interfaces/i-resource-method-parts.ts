import type { LiteralTypeService } from '../services/literal-type.service.js';
import type { RequestEntryService } from '../services/request-entry.service.js';
import type { SecurityRequirementService } from '../services/security-requirement.service.js';
import type { SourceFileRendererService } from '../services/source-file-renderer.service.js';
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
  /** Writes the operation's `__security` under per-endpoint security (protocol task 43). */
  securityRequirementService: SecurityRequirementService;
}
