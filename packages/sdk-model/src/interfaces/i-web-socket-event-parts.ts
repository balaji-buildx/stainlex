import type { KeyPathService } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { ModelReferenceService } from '../services/model-reference.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { TypeReferenceService } from '../services/type-reference.service.js';
import type { UnionModelService } from '../services/union-model.service.js';

/**
 * The services the WebSocket event service runs (F14).
 *
 * @remarks
 * Grouped because they travel together and the service's constructor would otherwise pass the
 * parameter cap.
 */
export interface IWebSocketEventParts {
  /** Locates each schema URI's key, for its findings' position. */
  keyPathService: KeyPathService;
  /** Turns each schema URI into a canonical reference, as a model's `openapi_uri` is. */
  modelReferenceService: ModelReferenceService;
  /** Finds the schema a reference names, and types it. */
  typeReferenceService: TypeReferenceService;
  /** Reports each skipped event variant at its spec node, once. */
  schemaDiagnosticService: SchemaDiagnosticService;
  /** Splits a reference's pointer into the segments a type is built at. */
  specPointerService: SpecPointerService;
  /** Lists where each event variant is written, as the union's type lists its variants. */
  unionModelService: UnionModelService;
}
