/**
 * The six transform commands the Stainless transforms reference documents (F5).
 *
 * @remarks
 * Real configs also name `extractToRefs`, `mergeObject` and `guessDiscriminantUnions`. No
 * Stainless source documents what they do, so they are not here: each is reported as
 * `Config/NotYetHonoured` and skipped (ruling S1, D38).
 */
export enum TransformCommand {
  update = 'update',
  append = 'append',
  merge = 'merge',
  remove = 'remove',
  copy = 'copy',
  move = 'move',
}
