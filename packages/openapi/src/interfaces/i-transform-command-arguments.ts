/**
 * The argument names one transform command reads, as the transforms reference lists them.
 */
export interface ITransformCommandArguments {
  /** The arguments the command cannot run without. */
  readonly required: readonly string[];
  /** The arguments it reads when they are present. */
  readonly optional: readonly string[];
}
