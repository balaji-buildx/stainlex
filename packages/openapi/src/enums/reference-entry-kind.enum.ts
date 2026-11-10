/**
 * What a path names on disk, without following it (D51).
 */
export enum ReferenceEntryKind {
  /** A symbolic link or a Windows junction, whose target has not been read yet. */
  link = 'link',
  /** A file or a directory. */
  other = 'other',
  /** Nothing exists at the path. */
  missing = 'missing',
}
