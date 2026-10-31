import type { KeyPathService } from '@stainlex/config';
import type { SpecPointerService, TransformTargetService } from '@stainlex/openapi';

import type { ModelAttributeService } from '../services/model-attribute.service.js';
import type { ModelExtensionService } from '../services/model-extension.service.js';
import type { ModelNamingService } from '../services/model-naming.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { TypeReferenceService } from '../services/type-reference.service.js';

/**
 * The services that reading the declared models uses.
 *
 * @remarks
 * Grouped because the declaration service's constructor would otherwise pass the parameter cap.
 */
export interface IModelDeclarationParts {
  /** Escapes a bare model name into a schema reference, and locates spec findings. */
  specPointerService: SpecPointerService;
  /** Evaluates a JSONPath model value in the transforms' dialect. */
  transformTargetService: TransformTargetService;
  /** Follows each declared reference chain, and fingerprints the schema at its end. */
  typeReferenceService: TypeReferenceService;
  /** Reads each model's deprecation and excluded targets. */
  modelAttributeService: ModelAttributeService;
  /** Reads the models the spec declares with `x-stainless-model`. */
  modelExtensionService: ModelExtensionService;
  /** Cases each model's name. */
  modelNamingService: ModelNamingService;
  /** Raises the findings located in the spec, once per code and pointer. */
  schemaDiagnosticService: SchemaDiagnosticService;
  /** Writes the key path a config finding sits on. */
  keyPathService: KeyPathService;
}
