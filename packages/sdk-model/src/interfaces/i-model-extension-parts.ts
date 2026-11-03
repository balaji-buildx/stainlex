import type { SpecPointerService } from '@stainlex/openapi';

import type { ModelAttributeService } from '../services/model-attribute.service.js';
import type { ModelNamingService } from '../services/model-naming.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { TargetAttributeService } from '../services/target-attribute.service.js';

/**
 * The services that reading `x-stainless-model` uses.
 *
 * @remarks
 * Grouped because the extension service's constructor would otherwise pass the parameter cap.
 */
export interface IModelExtensionParts {
  /** Writes and locates the extension's pointers. */
  specPointerService: SpecPointerService;
  /** Raises the findings located in the spec, once per pointer. */
  schemaDiagnosticService: SchemaDiagnosticService;
  /** Reports an extension of the wrong shape. */
  modelAttributeService: ModelAttributeService;
  /** Reads the extension's text, list and deprecation values. */
  targetAttributeService: TargetAttributeService;
  /** Writes and splits the dotted link to a model. */
  modelNamingService: ModelNamingService;
}
