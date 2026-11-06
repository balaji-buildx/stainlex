/**
 * What stainlex cannot verify about an edition switch it honours, raised as a Warning whenever the
 * switch is on (D34).
 *
 * @remarks
 * A switch is honoured once its documented behaviour is built. When Stainless documented only part
 * of what the switch changes, building the documented part is all stainlex can do, so the gap is
 * said once, at the key that switched it on, instead of being an Error that blocks the build (it
 * replaces ruling G49's Error for that switch).
 */
export interface IEditionSwitchCaveat {
  /** The catalogued Warning code, for example `Config/NormalizerV2Unverified`. */
  code: string;
  /**
   * What the switch does and what may still differ, as the end of a sentence that opens "<the
   * behaviour>, which edition <edition> switches on, ": `implements every documented difference
   * from V1, but undocumented differences may remain`.
   */
  consequence: string;
}
