import { randomInt } from 'node:crypto';

import type { IRandom } from '@stainlex/writer-kit';

/** How many distinct values `nextFloat` can return: 2^32, the full range of one `randomInt` draw. */
const floatResolution = 2 ** 32;

/**
 * Randomness from Node's cryptographic generator: the production adapter of the `IRandom` port
 * (architecture v2).
 *
 * @remarks
 * Randomness only names temporary things, such as the output writer's temporary directory, and
 * never reaches output bytes (P3). A cryptographic source is used so that two concurrent runs on one
 * machine cannot draw the same sequence the way two seeded generators started together could.
 */
export class CryptoRandom implements IRandom {
  /**
   * @returns a number in `[0, 1)`.
   */
  nextFloat(): number {
    return randomInt(floatResolution) / floatResolution;
  }
}
