import { encodeUTF8 } from './bytes';

/**
 * Encodes text or bytes as base64. Text is encoded from its UTF-8 bytes, so a credential with a
 * non-Latin-1 character encodes the same in every runtime; `null` and `undefined` encode as the empty
 * text. `btoa` and `TextEncoder` are in Node, Deno, Bun and browsers.
 */
export const toBase64 = (data: string | Uint8Array | null | undefined): string => {
  if (data === null || data === undefined) {
    return '';
  }
  const bytes = typeof data === 'string' ? encodeUTF8(data) : data;
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
};

/**
 * Decodes base64 text into the bytes it encodes. `atob` is in Node, Deno, Bun and browsers.
 */
export const fromBase64 = (str: string): Uint8Array => {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
};
