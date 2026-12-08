/** Which number of a version a set of commits raises. */
export enum VersionBump {
  /** The first number: a breaking change from `1.0.0`. */
  major = 'major',
  /** The second number: a `feat`. */
  minor = 'minor',
  /** The third number: a `fix` or `docs`. */
  patch = 'patch',
}
