/**
 * What `ci.yml` runs for one Python package manager form (Rye or uv).
 */
export interface ICiPackageManagerSteps {
  /** The workflow step lines that install the package manager, ending in a blank line. */
  installStepLines: readonly string[];
  /** The command that installs the project's dependencies. */
  syncCommand: string;
  /** The command that builds the distributions. */
  buildCommand: string;
}
