import { existsSync, lstatSync, readlinkSync, realpathSync } from 'node:fs';

import { ReferenceEntryKind } from '../enums/reference-entry-kind.enum.js';
import type { IReferenceFileSystem } from '../ports/reference-file-system.port.js';

/**
 * The production `IReferenceFileSystem`: `node:fs`, where `classify` uses `lstat` and `readLink`
 * uses `readlink`, so neither follows a link, and `classify` never throws.
 */
export class NodeReferenceFileSystem implements IReferenceFileSystem {
  exists(path: string): boolean {
    return existsSync(path);
  }

  realPath(path: string): string {
    return realpathSync.native(path);
  }

  classify(path: string): ReferenceEntryKind {
    try {
      return lstatSync(path).isSymbolicLink() ? ReferenceEntryKind.link : ReferenceEntryKind.other;
    } catch {
      // ENOENT, ENOTDIR (a file where a directory was expected) and EACCES alike: nothing the
      // walk can follow. The read that comes next reports the real cause, located at the `$ref`.
      return ReferenceEntryKind.missing;
    }
  }

  readLink(path: string): string {
    return readlinkSync(path);
  }
}
