/**
 * Patches a fixture's text for one test, failing loudly when the patch would not apply.
 *
 * @remarks
 * `String.prototype.replace` returns the text unchanged when the needle is missing, so a fixture
 * edit that no longer matches would silently test the unpatched fixture; one that matches twice
 * would patch more than the test means to. Every fixture patch in the specs goes through here
 * (review M9).
 *
 * @param text - the fixture's text.
 * @param needle - the exact text to replace, which must occur exactly once.
 * @param replacement - what replaces it.
 * @returns the patched text.
 * @throws Error when the needle is missing or occurs more than once.
 */
export function replaceOnce(text: string, needle: string, replacement: string): string {
  const first = text.indexOf(needle);
  if (first === -1) {
    throw new Error(
      `The fixture patch does not apply: ${JSON.stringify(needle)} is not in the text.`,
    );
  }
  if (text.includes(needle, first + needle.length)) {
    throw new Error(
      `The fixture patch is ambiguous: ${JSON.stringify(needle)} occurs more than once.`,
    );
  }
  return `${text.slice(0, first)}${replacement}${text.slice(first + needle.length)}`;
}
