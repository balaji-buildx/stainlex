/**
 * Whether a name a fixture uses is confirmed by a cited source (F48, appendix F.2).
 */
export enum AssumptionStatus {
  /** Raw 10 or raw 11 does not confirm the name; it was inferred from the source the entry cites. */
  unconfirmed = 'UNCONFIRMED',
  /** A real export or the vendor's reference confirms the name. */
  confirmed = 'CONFIRMED',
}
