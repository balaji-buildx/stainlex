/**
 * How the recorded requests are matched against the expected ones.
 */
export enum RequestOrder {
  /** One for one, in arrival order. */
  arrival = 'arrival',
  /** One to one, in any order. */
  any = 'any',
}
