/**
 * A documented key that a customer may have written at a second, undocumented placement, because
 * the Stainless docs never stated its section clearly.
 */
export interface IAmbiguousKeyPlacement {
  /** The documented key path, for example `prefer_title_over_refnames`. It wins when both are set. */
  keyPath: string;
  /** The other placement read with the same meaning, for example `settings.prefer_title_over_refnames`. */
  alternativeKeyPath: string;
}
