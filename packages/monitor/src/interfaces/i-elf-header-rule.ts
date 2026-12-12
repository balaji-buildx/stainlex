/**
 * What the start of an ELF file must hold for `monitor bundle` to ship it as the Lambda layer's Deno (F48, M16
 * rulings 2026-12-12). Offsets are into the file; two-byte fields are little-endian, which `identity` already requires.
 */
export interface IElfHeaderRule {
  /** How many bytes are read: up to and including `e_machine`. */
  readonly length: number;
  /** The first bytes: the magic `0x7F 'E' 'L' 'F'`, then `EI_CLASS` and `EI_DATA`. */
  readonly identity: readonly number[];
  /** Where `EI_OSABI` sits. */
  readonly osAbiOffset: number;
  /** The `EI_OSABI` values accepted: System V (0) and Linux (3). */
  readonly osAbis: readonly number[];
  /** Where `e_type` sits. */
  readonly typeOffset: number;
  /** The `e_type` values accepted: an executable (2) and a position-independent one (3). */
  readonly types: readonly number[];
  /** Where `e_machine` sits. */
  readonly machineOffset: number;
  /** The `e_machine` required: `EM_X86_64`. */
  readonly machine: number;
}
