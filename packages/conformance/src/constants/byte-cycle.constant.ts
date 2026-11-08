import { createHash } from 'node:crypto';

/**
 * The byte cycle: the deterministic content of every scripted `binary` body and every file argument
 * (M2b task 64).
 *
 * @remarks
 * Byte `i` of the cycle is `i mod 251`. 251 is prime and below 256, so the content never repeats on a
 * power-of-two boundary: a dropped, doubled or shifted chunk changes the hash. The server writes it,
 * the scenario runner writes it to file arguments, and the request-log comparison hashes it, all from
 * here.
 */
export const byteCycleModulus = 251;

/**
 * Builds the byte cycle of a length.
 *
 * @param length - how many bytes.
 * @returns the bytes, byte `i` being `i mod 251`.
 */
export function createByteCycle(length: number): Buffer {
  const bytes = Buffer.alloc(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = index % byteCycleModulus;
  }
  return bytes;
}

/**
 * Hashes the byte cycle of a length, as the log hashes a recorded body or part.
 *
 * @param length - how many bytes.
 * @returns the lower-case hex SHA-256 of {@link createByteCycle}`(length)`.
 */
export function hashByteCycle(length: number): string {
  return createHash('sha256').update(createByteCycle(length)).digest('hex');
}
