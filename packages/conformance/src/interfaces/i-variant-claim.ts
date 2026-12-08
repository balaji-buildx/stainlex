/** One variant a `targetExceptions` entry names, to check against the variants its driver has. */
export interface IVariantClaim {
  /** Whether the entry names a `build` variant or a `run` variant. */
  kind: 'build' | 'run';
  /** The entry's index in `targetExceptions`. */
  index: number;
  /** The entry's target. */
  target: string;
  /** The variant the entry names, if it names one. */
  variant: string | undefined;
  /** The variants the target's driver has; `undefined` for a target with no driver, which accepts any. */
  driverVariants: readonly string[] | undefined;
}
