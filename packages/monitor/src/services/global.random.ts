import type { IRandom } from '@stainlex/writer-kit';

/** How many distinct values `nextFloat` can return: 2^32, the full range of one 32-bit draw. */
const floatResolution = 2 ** 32;

/**
 * The production adapter of the `IRandom` port for every runner entry: `crypto.getRandomValues`, which Node, Lambda
 * and Workers all provide.
 */
export class GlobalRandom implements IRandom {
  /**
   * @returns a number in `[0, 1)`.
   */
  nextFloat(): number {
    const [draw = 0] = crypto.getRandomValues(new Uint32Array(1));
    return draw / floatResolution;
  }
}
