import type { KeyPathService } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { BodyParameterService } from '../services/body-parameter.service.js';
import type { DefaultValueService } from '../services/default-value.service.js';
import type { ParameterSerialisationService } from '../services/parameter-serialisation.service.js';
import type { PropertyExtensionService } from '../services/property-extension.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { TypeReferenceService } from '../services/type-reference.service.js';

/**
 * The services the method-parameter service runs.
 *
 * @remarks
 * Grouped because they travel together and the service's constructor would otherwise pass the
 * parameter cap.
 */
export interface IMethodParameterParts {
  /** Types each parameter. */
  typeReferenceService: TypeReferenceService;
  /** Writes and locates the key paths of the config findings. */
  keyPathService: KeyPathService;
  /** Reads each parameter schema's extensions. */
  propertyExtensionService: PropertyExtensionService;
  /** Checks a sent default against the parameter's type. */
  defaultValueService: DefaultValueService;
  /** Writes and locates each parameter schema's pointer. */
  specPointerService: SpecPointerService;
  /** Builds the request body's parameters. */
  bodyParameterService: BodyParameterService;
  /** Resolves each query parameter's encoding and reports a `style` that is not honoured. */
  parameterSerialisationService: ParameterSerialisationService;
  /** Raises the Notes about a path or header parameter once per build. */
  schemaDiagnosticService: SchemaDiagnosticService;
}
