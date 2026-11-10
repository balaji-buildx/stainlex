import type { IBootstrapModule } from './interfaces/i-bootstrap-module.js';

/**
 * Wires the bootstrap package: constructs its services and hands them to the composition root.
 *
 * @returns the package's services; none yet.
 * @remarks
 * There is no dependency-injection framework. The composition root in `packages/core` calls this
 * once. The package takes no M6 package dependency until the first task that uses one adds it.
 */
export function createBootstrapModule(): IBootstrapModule {
  return {};
}
