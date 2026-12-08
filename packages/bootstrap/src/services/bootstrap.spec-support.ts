import { createConfigModule } from '@stainlex/config';
import { SpecPointerService } from '@stainlex/openapi';
import { createSourcePositionsModule, YamlEditService } from '@stainlex/source-positions';

import { createBootstrapModule } from '../bootstrap.module.js';
import type { IBootstrapModule } from '../interfaces/i-bootstrap-module.js';

/**
 * Builds the bootstrap module for a spec, over a fresh pointer service and the real edition
 * service, so a spec exercises the wiring the composition root builds.
 *
 * @returns the package's services.
 */
export function createTestBootstrapModule(): IBootstrapModule {
  return createBootstrapModule(
    new SpecPointerService(),
    createConfigModule(createSourcePositionsModule().yamlSourceService).editionService,
    new YamlEditService(),
  );
}
