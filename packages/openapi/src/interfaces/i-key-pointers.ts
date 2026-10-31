/**
 * Where one key sits in the roots before a later root, and in the later root itself.
 */
export interface IKeyPointers {
  /** The RFC 6901 pointer in the roots before the later one, in the combined document. */
  first: string;
  /** The RFC 6901 pointer in the later root. */
  second: string;
}
