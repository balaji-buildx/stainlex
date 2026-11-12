import type { MigrationClassificationService } from '../services/migration-classification.service.js';

/**
 * The services the migrate package wires up, handed to the composition root.
 */
export interface IMigrateModule {
  /** Gives every config key and spec extension one status and its owning feature. */
  migrationClassificationService: MigrationClassificationService;
}
