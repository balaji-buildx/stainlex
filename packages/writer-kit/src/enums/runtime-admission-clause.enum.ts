/**
 * Why a runtime file a target writer ships counts as evidence of Stainless output: a clause of the
 * provenance rule (D103 item 2 as amended by ON-1; M5 design §3.0.2).
 */
export enum RuntimeAdmissionClause {
  /** (a) Identical in two independent SDKs. */
  a = 'a',
  /** (b) Its difference from an older SDK is a vintage change, also seen between another pair. */
  b = 'b',
  /** (c) A bannered generated file calls or imports it: its names and signatures only. */
  c = 'c',
  /** Single-source or not Stainless output: written to the F20 contract, never a public shape. */
  contract = 'contract',
}
