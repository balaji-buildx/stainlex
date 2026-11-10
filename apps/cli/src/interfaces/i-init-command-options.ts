/**
 * The flags of `stainlex init`, as commander parses them (F42). `--spec` is the global flag.
 */
export interface IInitCommandOptions {
  /** `--org`: the name `<ORG>` and `organization.name` take; the spec's `info.title` when absent. */
  org?: string;
}
