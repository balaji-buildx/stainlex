/**
 * A plain-text value the Runscope importer kept, listed for review (appendix 2 J.4, appendix C.4 "Values kept as
 * plain text — review"). It never holds the value.
 */
export interface IKeptValue {
  /** The variable name, `baseUrl` for an environment's base URL, or the header of an entropy-exempt value. */
  name: string;
  /** Where it is, as {@link IMovedSecret.sourcePath}. */
  sourcePath: string;
}
