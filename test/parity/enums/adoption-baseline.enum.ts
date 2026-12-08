/**
 * What an adoption repository's G0 is (task 641).
 */
export enum AdoptionBaseline {
  /** Stainlex's own build of the pinned inputs at the manifest's version: constructed, labelled. */
  constructed = 'constructed',
  /** The pinned SDK tree itself, as Stainless last wrote it (a `next` commit, so it may hold custom code). */
  pinnedTree = 'pinnedTree',
}
