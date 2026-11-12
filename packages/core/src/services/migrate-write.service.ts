import { readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import type { MigrationRewriteKind, MigrationRewriteService } from '@stainlex/migrate';

import { MigrateConfigIoException } from '../exceptions/migrate-config-io.exception.js';

/**
 * Applies `stainlex migrate --write` to the config file (F46): the only file `migrate` ever writes.
 *
 * @remarks
 * - The file is written only when a rewrite changed its text, so a config that needs neither rewrite
 *   keeps its bytes, and its modification time.
 * - The write is atomic, as `lint --fix`'s: a temporary file in the same directory with the
 *   original's mode, renamed over the config. The file's line endings (LF or CRLF) are kept.
 */
export class MigrateWriteService {
  /**
   * @param migrationRewriteService - rewrites the config's text.
   */
  constructor(private readonly migrationRewriteService: MigrationRewriteService) {}

  /**
   * Rewrites the config file in place.
   *
   * @param path - the config file's path.
   * @param file - the config file relative to the workspace root, for messages.
   * @returns the rewrites that applied; empty when the file was left untouched.
   * @throws MigrateConfigIoException when the file cannot be read or written.
   */
  rewriteConfig(path: string, file: string): readonly MigrationRewriteKind[] {
    const original = this.read(path, file);
    const { text, applied } = this.migrationRewriteService.rewrite(
      original.replaceAll('\r\n', '\n'),
    );
    if (applied.length > 0) {
      const isCrlf = original.includes('\r\n');
      this.writeAtomically(path, file, isCrlf ? text.replaceAll('\n', '\r\n') : text);
    }
    return applied;
  }

  /** Reads the config, mapping an operating-system failure to a typed exception. */
  private read(path: string, file: string): string {
    try {
      return readFileSync(path, 'utf8');
    } catch (error) {
      throw new MigrateConfigIoException(file, 'read', this.describe(error));
    }
  }

  /** Writes a temporary file beside the config and renames it over the config. */
  private writeAtomically(path: string, file: string, text: string): void {
    const temporaryPath = join(dirname(path), `.${basename(path)}.stainlex-migrate.tmp`);
    try {
      writeFileSync(temporaryPath, text, { mode: statSync(path).mode });
      renameSync(temporaryPath, path);
    } catch (error) {
      rmSync(temporaryPath, { force: true });
      throw new MigrateConfigIoException(file, 'write', this.describe(error));
    }
  }

  /** The message of a thrown value. */
  private describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
