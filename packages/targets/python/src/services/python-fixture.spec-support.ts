import { fileURLToPath } from 'node:url';

import { ModelNamingService } from '@stainlex/sdk-model';

import { createPythonModule } from '../python.module.js';
import type { IPythonModule } from '../interfaces/i-python-module.js';

/** The Python skeleton's reduction of the conformance `client-core` fixture. */
export const skeletonFixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/target-python/client-core/', import.meta.url),
);

/**
 * The Python module, wired as the composition root wires it.
 *
 * @returns the writer, the formatter and the driver.
 */
export function createTestPythonModule(): IPythonModule {
  return createPythonModule(new ModelNamingService());
}
