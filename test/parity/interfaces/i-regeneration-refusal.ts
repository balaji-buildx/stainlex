import type { IExpectedRefusingCode } from './i-expected-refusing-code.js';

/**
 * Where an adoption fixture's synthetic regenerations stop building (task py-adopt): the first
 * regeneration whose patched inputs the target writer refuses, and the Error codes each refused
 * regeneration raises. The patches are cumulative, so every later regeneration is refused too.
 */
export interface IRegenerationRefusal {
  /** The first refused regeneration, from 1 to 10. */
  fromRegeneration: number;
  /** The Error codes each refused regeneration raises, each with its count, sorted by code. */
  codes: IExpectedRefusingCode[];
}
