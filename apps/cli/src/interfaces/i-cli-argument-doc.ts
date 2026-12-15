/**
 * One positional argument of a documented `stainlex` command, as commander registers it.
 */
export interface ICliArgumentDoc {
  /** The argument's name, for example `spec`. */
  name: string;
  /** What the argument is, or an empty string when none was given. */
  description: string;
  /** Whether the command refuses to run without it (`<name>`, not `[name]`). */
  required: boolean;
  /** Whether it takes any number of values (`<name...>`). */
  variadic: boolean;
}
