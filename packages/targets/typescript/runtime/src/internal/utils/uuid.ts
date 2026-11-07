/**
 * The part of the Web Crypto global this module reads. It may be absent, as in an older runtime, and
 * either of its functions may be missing, so none is assumed.
 */
type CryptoGlobals = {
  crypto?:
    | {
        randomUUID?: (() => string) | undefined;
        getRandomValues?: ((bytes: Uint8Array) => Uint8Array) | undefined;
      }
    | undefined;
};

/** How many random bytes a UUID holds. */
const uuidByteLength = 16;

/**
 * Fills a UUID's bytes with random values: from `crypto.getRandomValues` when the runtime has it,
 * else from `Math.random`, which is not cryptographically strong but is enough for an idempotency key.
 */
const randomBytes = (crypto: CryptoGlobals['crypto']): Uint8Array => {
  const bytes = new Uint8Array(uuidByteLength);
  if (crypto?.getRandomValues !== undefined) {
    return crypto.getRandomValues(bytes);
  }
  return bytes.map(() => Math.floor(Math.random() * 0x100));
};

/**
 * Returns a random RFC 4122 version 4 UUID, such as `0b9e2c4a-7f1d-4c3e-9a2b-5d6e7f809a1b`.
 *
 * It is `crypto.randomUUID()` when the runtime has it. Otherwise the 16 random bytes get the version
 * nibble `4` and the variant bits `10`, and are written as lower-case hex in the 8-4-4-4-12 groups.
 */
export const uuid4 = (): string => {
  const globals: CryptoGlobals = globalThis;
  if (globals.crypto?.randomUUID !== undefined) {
    return globals.crypto.randomUUID();
  }
  const bytes = randomBytes(globals.crypto);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
};
