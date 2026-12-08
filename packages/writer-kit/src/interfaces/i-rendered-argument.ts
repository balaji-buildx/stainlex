/**
 * One named argument of an example call, already rendered: its name in the target and its value as
 * source text.
 */
export interface IRenderedArgument {
  /** The argument's name in the target, as the target's profile names it. */
  name: string;
  /** The value, as source text, such as a literal or an environment read. */
  valueSource: string;
  /** A comment written beside the argument, without its comment marker, or `null` for none. */
  comment: string | null;
}
