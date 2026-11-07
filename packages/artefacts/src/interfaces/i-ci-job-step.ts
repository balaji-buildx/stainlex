/** The step a CI job of a generated SDK ends with: a bash script of the SDK's `scripts/`. */
export interface ICiJobStep {
  /** The step's name in the workflow. */
  name: string;
  /** The script it runs, such as `lint`. */
  script: string;
}
