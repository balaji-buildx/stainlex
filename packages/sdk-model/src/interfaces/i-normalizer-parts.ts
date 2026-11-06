import type { EditionService } from '@stainlex/config';
import type { ReferenceResolverService, SpecPointerService } from '@stainlex/openapi';

import type { ModelNamingService } from '../services/model-naming.service.js';
import type { NamingOverrideExtensionService } from '../services/naming-override-extension.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { UnionModelService } from '../services/union-model.service.js';

/**
 * The services `NormalizerService` reads the normalizer switch, names shared types and reports
 * V1's differences with.
 */
export interface INormalizerParts {
  /** Answers whether the `normalizerV2` switch is on. */
  editionService: EditionService;
  /** Reads a reference's pointer segments and locates a shared type's schema. */
  specPointerService: SpecPointerService;
  /** Looks up a referenced schema's description without reporting it again. */
  referenceResolverService: ReferenceResolverService;
  /** Raises `Schema/NormalizerV1Difference` once per schema. */
  schemaDiagnosticService: SchemaDiagnosticService;
  /** Reports the naming overrides of a union V1 merges away, which nothing carries then. */
  namingOverrideExtensionService: NamingOverrideExtensionService;
  /** Cases a shared type's name. */
  modelNamingService: ModelNamingService;
  /**
   * Tells a union's `{type: 'null'}` entry, which makes a reference nullable, and where each of a
   * union's variants is written.
   */
  unionModelService: UnionModelService;
}
