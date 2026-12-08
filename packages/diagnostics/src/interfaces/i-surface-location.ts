/**
 * A symbol of an SDK's public surface that a diagnostic is about (F41).
 */
export interface ISurfaceLocation {
  /** The target the surface belongs to, for example `typescript`. */
  target: string;
  /**
   * The symbol's owner path exactly as the target's surface reader reports it and the surface diff
   * names it, for example `Client.messages.create`. Never an alias path of the same symbol.
   */
  symbol: string;
}
