/**
 * One group of `stainlex` commands in the CLI reference, a step of the workflow.
 */
export interface ICliCommandGroup {
  /** The group's name as the reference prints it, for example `Get started`. */
  name: string;
  /** Where the group comes in the reference, from 1. */
  order: number;
  /** The full paths of its commands, in the order the reference lists them. */
  commands: readonly string[];
}
