import type { KeyPathService } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { CarriedExtensionService } from '../services/carried-extension.service.js';
import type { DurationService } from '../services/duration.service.js';
import type { MediaTypeChoiceService } from '../services/media-type-choice.service.js';
import type { ModelNamingService } from '../services/model-naming.service.js';
import type { NamingOverrideExtensionService } from '../services/naming-override-extension.service.js';
import type { NestedTypeNamingService } from '../services/nested-type-naming.service.js';
import type { NormalizerService } from '../services/normalizer.service.js';
import type { ParameterSerialisationService } from '../services/parameter-serialisation.service.js';
import type { PropertyExtensionService } from '../services/property-extension.service.js';
import type { SchemaExtensionService } from '../services/schema-extension.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { SecuritySchemeSourceService } from '../services/security-scheme-source.service.js';
import type { StreamingHandlerService } from '../services/streaming-handler.service.js';
import type { StreamingModelService } from '../services/streaming-model.service.js';
import type { TargetAttributeService } from '../services/target-attribute.service.js';
import type { TypeReferenceService } from '../services/type-reference.service.js';
import type { UnionModelService } from '../services/union-model.service.js';

/**
 * The stateless services the sdk-model module builds once and hands to every part that needs them.
 *
 * @remarks
 * One instance each, so no wiring function builds a second copy of a service another already has.
 */
export interface ISdkModelSharedServices {
  /** Writes and locates config key paths. */
  keyPathService: KeyPathService;
  /** Writes and locates JSON pointers. */
  specPointerService: SpecPointerService;
  /** Resolves the security schemes and root security list from the spec and the config (F11). */
  securitySchemeSourceService: SecuritySchemeSourceService;
  /** Names models, type prefixes and methods' types. */
  modelNamingService: ModelNamingService;
  /** Records schema findings at their spec pointer. */
  schemaDiagnosticService: SchemaDiagnosticService;
  /** Names shared types and resolves descriptions under normalizer V2 (F7, D34, D42). */
  normalizerService: NormalizerService;
  /** Types each schema. */
  typeReferenceService: TypeReferenceService;
  /** Reads `skip`, `only` and `deprecated` values. */
  targetAttributeService: TargetAttributeService;
  /** Reads a property's extensions. */
  propertyExtensionService: PropertyExtensionService;
  /** Reads the extensions any schema carries: its deprecation, skip and array suffix. */
  schemaExtensionService: SchemaExtensionService;
  /** Reads a schema's naming overrides and hands them to the type that carries them. */
  namingOverrideExtensionService: NamingOverrideExtensionService;
  /** Names the nested types of a named type. */
  nestedTypeNamingService: NestedTypeNamingService;
  /** Reads the extensions the SDK model carries for other targets. */
  carriedExtensionService: CarriedExtensionService;
  /** Resolves each query parameter's encoding and refuses non-default `query_settings`. */
  parameterSerialisationService: ParameterSerialisationService;
  /** Types unions and lists where each variant is written. */
  unionModelService: UnionModelService;
  /**
   * Chooses the media type each body travels as, reads its encoding and kind, and raises the F15
   * findings about it.
   */
  mediaTypeChoiceService: MediaTypeChoiceService;
  /** Checks each streaming method's params and models how it streams (F14). */
  streamingModelService: StreamingModelService;
  /** Reads and checks the SDK-wide `streaming.on_event` handlers (F14). */
  streamingHandlerService: StreamingHandlerService;
  /** Reads the config's timeouts: the client's and each method's (F12). */
  durationService: DurationService;
}
