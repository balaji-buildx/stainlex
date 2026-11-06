/**
 * Where a `diagnostics.ignored` rule applies.
 */
export enum SuppressionKind {
  /** Every instance of the code (`<Code>: true`). */
  everywhere = 'everywhere',
  /** Only the instances at one spec or config location, and below it. */
  location = 'location',
  /** Only the instances for one target. */
  target = 'target',
}
