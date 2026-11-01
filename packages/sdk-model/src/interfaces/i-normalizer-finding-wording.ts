/** What a `Schema/NormalizerV1Difference` finding says about the one place V1 changes the output. */
export interface INormalizerFindingWording {
  /** What V1 did here, as a sentence opening: `This property is documented with ...`. */
  subject: string;
  /** What the user can do instead. */
  fix: string;
}
