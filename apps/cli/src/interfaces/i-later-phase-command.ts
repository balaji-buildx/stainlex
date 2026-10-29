/**
 * A `stainlex` command F42 specifies that is not built yet.
 */
export interface ILaterPhaseCommand {
  /** The command name, for example `init`. */
  name: string;
  /** The feature that owns it, for example `F9`. */
  feature: string;
  /** The phase its feature lands in, from the feature page's `phase:`. */
  phase: number;
}
