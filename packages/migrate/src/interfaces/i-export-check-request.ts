import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IExportConfigRepository } from './i-export-config-repository.js';
import type { IMigrationClassification } from './i-migration-classification.js';
import type { IMigrationInputs } from './i-migration-inputs.js';

/**
 * What `migrate --check-export` checks.
 */
export interface IExportCheckRequest {
  /** The directory the migration's relative paths are relative to. */
  workspaceRoot: string;
  /** What the migration read: the config, and the specs with their hash (`null` when none loaded). */
  inputs: IMigrationInputs;
  /** The classification, or `null` when the config did not parse and validate. */
  classification: IMigrationClassification | null;
  /** The config's source repository, or `null` when the customer gave none. */
  configRepository: IExportConfigRepository | null;
  /** The exported transformed spec (X3), relative to `workspaceRoot`, or `null` when none was given. */
  transformedSpecPath: string | null;
  /** The exported build record (X5), relative to `workspaceRoot`, or `null` when none was given. */
  buildRecordPath: string | null;
  /** The mirrored repositories (`--repo`, repeatable), in the order given. */
  repositoryPaths: readonly string[];
  /** Receives one diagnostic per missing item. */
  collector: DiagnosticCollector;
}
