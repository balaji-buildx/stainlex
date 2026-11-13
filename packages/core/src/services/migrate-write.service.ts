import type { IMigrationRewrite, MigrationRewriteService } from '@stainlex/migrate';

import { MigrateConfigIoException } from '../exceptions/migrate-config-io.exception.js';
import type { IIoFailureMapper } from '../interfaces/i-io-failure-mapper.js';
import { AtomicFileService } from './atomic-file.service.js';

/**
 * Applies `stainlex migrate --write` to the config file (F46): the only file `migrate` ever writes.
 *
 * @remarks
 * - The file is written only when a rewrite changed its text, so a config that needs neither rewrite
 *   keeps its bytes, and its modification time.
 * - The write is atomic, through the same `AtomicFileService` as `lint --fix`. The file's line
 *   endings (LF or CRLF) are kept.
 */
export class MigrateWriteService {
  private readonly atomicFileService = new AtomicFileService();

  /**
   * @param migrationRewriteService - rewrites the config's text.
   */
  constructor(private readonly migrationRewriteService: MigrationRewriteService) {}

  /**
   * Rewrites the config file in place.
   *
   * @param path - the config file's path.
   * @param file - the config file relative to the workspace root, for messages.
   * @returns the rewrite: which rewrites applied (none when the file was left untouched) and the
   *   edition dropped.
   * @throws MigrateConfigIoException when the file cannot be read or written.
   */
  rewriteConfig(path: string, file: string): IMigrationRewrite {
    const toFailure: IIoFailureMapper = (action, reason) =>
      new MigrateConfigIoException(file, action, reason);
    const original = this.atomicFileService.readText(path, toFailure);
    const rewrite = this.migrationRewriteService.rewrite(original.replaceAll('\r\n', '\n'));
    if (rewrite.applied.length > 0) {
      const isCrlf = original.includes('\r\n');
      this.atomicFileService.writeAtomically(
        path,
        isCrlf ? rewrite.text.replaceAll('\n', '\r\n') : rewrite.text,
        toFailure,
      );
    }
    return rewrite;
  }
}
