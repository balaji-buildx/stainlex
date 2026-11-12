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
   * `Config/NotYetHonoured`, the local key's own code (`Migration/HostedServiceKey`, or
   * `Config/MockServerSubstituted`), or the rename's own code.
   *
   * @remarks
   * `notYetHonoured` with a `null` code is valid: the key has no pattern of its own (a container
   * such as `targets.go.options`, or a free-form map entry), so the build's report raises its
   * `Config/NotYetHonoured` on the keys beneath it. Its `owner` is then the nearest owned ancestor's,
   * or `null` when none has one.
   */
  diagnosticCode: string | null;
  /** The key a renamed key is read as, or `null` for any other status. */
  replacement: string | null;
}
