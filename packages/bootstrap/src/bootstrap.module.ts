import { SpecPointerService } from '@stainlex/openapi';

import type { IBootstrapModule } from './interfaces/i-bootstrap-module.js';
import { MethodGuessService } from './services/method-guess.service.js';
import { ModelGuessService } from './services/model-guess.service.js';
import { ResourceGuessService } from './services/resource-guess.service.js';
import { SchemaReferenceService } from './services/schema-reference.service.js';
import { SpecWalkService } from './services/spec-walk.service.js';

/**
 * Wires the bootstrap package: constructs its services and hands them to the composition root.
 *
 * @returns the package's services.
 * @remarks
 * There is no dependency-injection framework. The composition root in `packages/core` calls this
 * once. The caller reads the spec through the OpenAPI package's loader, so this package takes the
 * loaded document and never parses a spec itself.
 */
export function createBootstrapModule(): IBootstrapModule {
  const specWalkService = new SpecWalkService();
  return {
    specWalkService,
    resourceGuessService: new ResourceGuessService(specWalkService),
    methodGuessService: new MethodGuessService(),
    modelGuessService: new ModelGuessService(
      specWalkService,
      new SchemaReferenceService(new SpecPointerService()),
    ),
  };
}
