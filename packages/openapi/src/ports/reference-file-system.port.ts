import type { ReferenceEntryKind } from '../enums/reference-entry-kind.enum.js';

/**
 * The file system calls `ReferenceBoundaryService` makes while confining a spec's local `$ref`s
 * (D51).
 *
 * @remarks
 * A port so the tests can stub a junction to a UNC share and prove the service refuses it without
 * ever asking the platform to resolve it: resolving such a path opens an SMB connection to a host
 * the spec chose.
 */
export interface IReferenceFileSystem {
  /** Whether anything exists at the path, following links. */
  exists(path: string): boolean;

  /** The real path of an existing path, following every link in it. */
  realPath(path: string): string;

  /**
   * What the path names, without following it.
   *
   * @param path - a path whose parent directory is already known to be local.
   */
  classify(path: string): ReferenceEntryKind;

  /**
   * Reads where a link points, one hop only, exactly as the link spells it.
   *
   * @param path - a path `classify` reported as a link.
   */
  readLink(path: string): string;
}
