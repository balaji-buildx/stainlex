/**
 * The span of author times, in whole seconds since the epoch, of the commits one author wrote.
 */
export interface IBotAuthorSeconds {
  /** The newest author time. */
  newest: number;
  /** The oldest author time. */
  oldest: number;
}
