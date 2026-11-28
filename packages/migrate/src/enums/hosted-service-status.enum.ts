/**
 * How `stainlex adopt` leaves one hosted piece of the publishing handover (publishing handover §1,
 * M7 design §3.5): the three marks the adoption report gives H1 to H12.
 */
export enum HostedServiceStatus {
  /** Adoption itself replaces the piece. */
  doneByAdopt = 'done by adopt',
  /** Adoption compared the repository before and after and found the replacement in place. */
  verified = 'verified',
  /** The customer replaces it by hand; adoption cannot do or check it. */
  manual = 'manual',
}
