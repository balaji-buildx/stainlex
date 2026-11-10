import type { IMigrateModule } from './interfaces/i-migrate-module.js';

/**
 * Wires the migrate package: constructs its services and hands them to the composition root.
 *
 * @returns the package's services; none yet.
 * @remarks
 * There is no dependency-injection framework. The composition root in `packages/core` calls this
 * once. The package takes no M6 package dependency until the first task that uses one adds it.
 */
export function createMigrateModule(): IMigrateModule {
  return {};
}
