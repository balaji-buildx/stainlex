/**
 * What packing one target's preview artefact needs (M6 task 587).
 */
export interface IArtefactPackRequest {
  /** The target name, for example `typescript`. */
  target: string;
  /** The head's generated output for the target. */
  outputDirectory: string;
  /** The preview's output directory; packed files go under its `artefacts/<target>/`. */
  previewDirectory: string;
  /** The pull request's head branch, which names the Go preview branch. */
  headRef: string;
  /** The target's workspace output path, the SDK repository the Go module commit goes into. */
  repositoryPath: string | null;
  /** The commit message of the Go module commit: the target's proposed message. */
  commitMessage: string;
}
