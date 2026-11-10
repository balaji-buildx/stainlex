/**
 * Joins byte buffers into one, in order.
 *
 * @param buffers - the buffers.
 * @returns a new buffer holding every byte of each.
 */
export function concatBytes(buffers: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(buffers.reduce((length, buffer) => length + buffer.length, 0));
  let offset = 0;
  for (const buffer of buffers) {
    output.set(buffer, offset);
    offset += buffer.length;
  }
  return output;
}

/** The `encode` of the one `TextEncoder` `encodeUTF8` uses, made on first use. */
let encodeWithSharedEncoder: ((text: string) => Uint8Array) | undefined;

/** The `decode` of the one `TextDecoder` `decodeUTF8` uses, made on first use. */
let decodeWithSharedDecoder: ((bytes: Uint8Array) => string) | undefined;

/**
 * Encodes text as UTF-8 bytes.
 *
 * @param text - the text.
 * @returns its bytes.
 */
export function encodeUTF8(text: string): Uint8Array {
  if (encodeWithSharedEncoder === undefined) {
    const encoder = new TextEncoder();
    encodeWithSharedEncoder = (input): Uint8Array => encoder.encode(input);
  }
  return encodeWithSharedEncoder(text);
}

/**
 * Decodes UTF-8 bytes as text.
 *
 * @param bytes - the bytes.
 * @returns the text.
 */
export function decodeUTF8(bytes: Uint8Array): string {
  if (decodeWithSharedDecoder === undefined) {
    const decoder = new TextDecoder();
    decodeWithSharedDecoder = (input): string => decoder.decode(input);
  }
  return decodeWithSharedDecoder(bytes);
}
