import type { MigrationKeyStatus } from '../enums/migration-key-status.enum.js';

/**
 * One config key or spec extension, with the status the migration report gives it.
 */
export interface IClassifiedKey {
  /** The config key path as the config writes it, or the extension name. */
  key: string;
  /** The key's single status. */
  status: MigrationKeyStatus;
  /** The feature that owns the key, for example `F21`; `null` for an undocumented key. */
  owner: string | null;
  /**
   * The diagnostic the key raises, or `null` when it raises none: `Config/UndocumentedKey`,
   * `Config/NotYetHonoured`, `Migration/HostedServiceKey`, or the rename's own code.
   */
  diagnosticCode: string | null;
  /** The key a renamed key is read as, or `null` for any other status. */
  replacement: string | null;
}
