/**
 * Encodes a string as base64, from its UTF-8 bytes, so a credential with a non-Latin-1 character
 * encodes the same in every runtime. `btoa` and `TextEncoder` are in Node, Deno, Bun and browsers.
 */
export const toBase64 = (value: string): string => {
  const bytes = new TextEncoder().encode(value);
  return btoa(String.fromCharCode(...bytes));
};
