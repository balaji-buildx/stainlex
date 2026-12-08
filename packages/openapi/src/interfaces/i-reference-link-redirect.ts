/**
 * Where a link sends the walk of a local `$ref`'s path: a real directory to continue from and the
 * path components still to follow below it (D51).
 */
export interface IReferenceLinkRedirect {
  /** A real directory inside the boundary. */
  directory: string;
  /** The components to follow from it, `..` included, exactly as the link spells them. */
  components: readonly string[];
}
