import type { ComposedTypeService } from '../services/composed-type.service.js';
import type { IndexSignatureService } from '../services/index-signature.service.js';
import type { LiteralTypeService } from '../services/literal-type.service.js';
import type { NestedTypeDeclarationService } from '../services/nested-type-declaration.service.js';
import type { SourceFileRendererService } from '../services/source-file-renderer.service.js';
import type { TypePositionService } from '../services/type-position.service.js';
import type { TypeScriptNamingService } from '../services/typescript-naming.service.js';

/**
 * The services the type writer runs, one per kind of type it writes, plus the one that names the
 * model a reference is written as.
 *
 * @remarks
 * Grouped because they travel together and the type writer's constructor would otherwise pass the
 * parameter cap.
 */
export interface ITypeDeclarationParts {
  /** Writes wire names as property keys. */
  typeScriptNamingService: TypeScriptNamingService;
  /** Declares the namespaces of nested types. */
  nestedTypeDeclarationService: NestedTypeDeclarationService;
  /** Writes the literal types of enums and constants. */
  literalTypeService: LiteralTypeService;
  /** Writes `allOf` compositions and intersections. */
  composedTypeService: ComposedTypeService;
  /** Writes the index signature of an object with properties beside `additionalProperties`. */
  indexSignatureService: IndexSignatureService;
  /** Names the model a reference is written as in a position. */
  typePositionService: TypePositionService;
  /** Writes the doc comment of a model and of a property. */
  sourceFileRendererService: SourceFileRendererService;
}
