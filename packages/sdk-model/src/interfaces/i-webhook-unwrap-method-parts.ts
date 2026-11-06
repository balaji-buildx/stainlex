import type { KeyPathService } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { EndpointShapeService } from '../services/endpoint-shape.service.js';
import type { MethodConfigReadService } from '../services/method-config-read.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { TypeReferenceService } from '../services/type-reference.service.js';

/**
 * The services the webhook-unwrap method service runs.
 *
 * @remarks
 * Grouped because they travel together and the service's constructor would otherwise pass the
 * parameter cap.
 */
export interface IWebhookUnwrapMethodParts {
  /** Writes and locates a method's config keys, for its findings and its `configPointer`. */
  keyPathService: KeyPathService;
  /** Writes the pointer of a webhook entry or request body, for the spec findings about it. */
  specPointerService: SpecPointerService;
  /** Raises a spec finding once per node, however many methods unwrap it. */
  schemaDiagnosticService: SchemaDiagnosticService;
  /** Follows each webhook operation's request body through any `$ref` to its media types. */
  endpointShapeService: EndpointShapeService;
  /** Types the event union from the request body schemas. */
  typeReferenceService: TypeReferenceService;
  /** Reads the method's attributes and reports the keys it does not apply. */
  methodConfigReadService: MethodConfigReadService;
}
