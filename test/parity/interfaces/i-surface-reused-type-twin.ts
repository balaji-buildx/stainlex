/**
 * How a row borrows the class of a reused type's member (ruling ON-32): the reference reuses a type
 * in place of the generated container that holds the row, as a reuse rule's rows record, and the
 * reused type's member of the same name carries the same difference.
 */
export interface ISurfaceReusedTypeTwin {
  /** The rule whose `memberType` rows record each reuse: the reference reads the reused type where the generated SDK reads its own container. */
  reuseRuleId: string;
  /** The namespace segment removed from the row's container before the reuse is looked up (`Beta`). */
  segment: string;
}
