/** One build the F37 suite commits onto an SDK clone's `generated` branch (M6b task 570). */
export interface IF37Build {
  /** The directory holding the generator's output for this build. */
  readonly tree: string;
  /** The MD5 of the spec it was built from, recorded in the `Stainlex-Spec-Hash` trailer. */
  readonly specHash: string;
  /** The MD5 of the config it was built from, recorded in the `Stainlex-Config-Hash` trailer. */
  readonly configHash: string;
}
