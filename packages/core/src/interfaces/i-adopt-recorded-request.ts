/**
 * What `stainlex adopt --resume` and `adopt --rollback` act on: the adoption an earlier run
 * recorded in its scratch clone (F46, task 628-W).
 */
export interface IAdoptRecordedRequest {
  /** The Stainless-generated repository that was adopted, absolute. It is never written. */
  repositoryPath: string;
  /** Where stainlex was run, absolute: the scratch clone is under its `.stainlex/adopt/`. */
  startDirectory: string;
  /** Whether `--push` is on: the resume pushes and opens the adoption PR or conflict review. */
  isPushing: boolean;
}
