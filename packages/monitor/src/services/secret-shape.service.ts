import {
  credentialShapePattern,
  entropyExemptHeaderNames,
  jwtShapePattern,
  minSecretEntropyBits,
  minSecretLength,
  prefixedTokenShapePattern,
  keyedSecretValuePattern,
  keyNamePattern,
  nonSecretLongValuePattern,
  secretNamePattern,
} from '../constants/secret-shape.constant.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';

/**
 * Tells what looks like a secret, by its name or by its text.
 *
 * @remarks
 * The one definition: the loader warns on what it finds (`Monitor/LiteralSecret`), and the Runscope importer moves
 * the same values to `{{env.NAME}}`, so the two never disagree.
 */
export class SecretShapeService {
  /**
   * Tells whether a key, header or variable name holds a secret, given the value it holds.
   *
   * @param name - the name as written.
   * @param value - the value under it, with no template in it.
   * @returns `true` when the name contains `auth`, `token`, `secret`, `password`, `cookie`, `session`, `signature`,
   *   or `key` after a credential word (`secretNamePattern`), in any case; or when it contains `key` otherwise and the
   *   value is token-shaped (`keyedSecretValuePattern`).
   */
  isSecretName(name: string, value: string): boolean {
    return (
      secretNamePattern.test(name) ||
      (keyNamePattern.test(name) && keyedSecretValuePattern.test(value))
    );
  }

  /**
   * Tells whether a literal's text has a secret's shape.
   *
   * @param value - the text, with no template in it.
   * @param headerName - the HTTP header the value is sent under ({@link toHeaderName}); `''` for any other place.
   * @returns `true` for a `Bearer` or `Basic` credential, a JWT, a prefixed API token, or a single run of 20 or
   *   more characters with no whitespace, at 4.0 or more bits of entropy per character, that is not a URL or a
   *   camel-case word (`nonSecretLongValuePattern`); the entropy test is skipped for a well-known
   *   header (`entropyExemptHeaderNames`, any case), so `Content-Type` is never moved for its length.
   */
  isSecretValue(value: string, headerName: string): boolean {
    return (
      this.hasCredentialShape(value) ||
      (!entropyExemptHeaderNames.has(headerName.toLowerCase()) && this.isHighEntropy(value))
    );
  }

  /**
   * Tells whether a value is plain only because its header is exempt from the entropy test, so it is listed for
   * review instead of moved.
   *
   * @param value - the text, with no template in it.
   * @param headerName - the HTTP header the value is sent under; `''` for any other place.
   * @returns `true` for a high-entropy value with no credential shape under a well-known header.
   */
  isExemptHeaderValue(value: string, headerName: string): boolean {
    return (
      entropyExemptHeaderNames.has(headerName.toLowerCase()) &&
      !this.hasCredentialShape(value) &&
      this.isHighEntropy(value)
    );
  }

  /**
   * The HTTP header a literal is sent under: its name when it sits directly in a request's or an environment's
   * `headers` map, else `''`, so a JSON key, query parameter, form field, variable or `with` entry named `host` or
   * `accept` is never exempt.
   *
   * @param candidate - the literal and where it is written.
   * @returns the header name, or `''`.
   */
  toHeaderName(candidate: ILiteralCandidate): string {
    const { segments } = candidate;
    const isRequestHeader = segments.at(-3) === 'request';
    const isEnvironmentHeader = segments.length === 4 && segments[0] === 'environments';
    return segments.at(-2) === 'headers' && (isRequestHeader || isEnvironmentHeader)
      ? candidate.name
      : '';
  }

  /** A `Bearer` or `Basic` credential, a JWT or a prefixed API token. */
  private hasCredentialShape(value: string): boolean {
    return (
      credentialShapePattern.test(value) ||
      jwtShapePattern.test(value) ||
      prefixedTokenShapePattern.test(value)
    );
  }

  /** A long run of non-blank characters, not a URL or a camel-case word, whose Shannon entropy is at or above the threshold. */
  private isHighEntropy(value: string): boolean {
    if (
      value.length < minSecretLength ||
      /\s/.test(value) ||
      nonSecretLongValuePattern.test(value)
    ) {
      return false;
    }
    const counts = new Map<string, number>();
    for (const character of value) {
      counts.set(character, (counts.get(character) ?? 0) + 1);
    }
    let bits = 0;
    for (const count of counts.values()) {
      const share = count / value.length;
      bits -= share * Math.log2(share);
    }
    return bits >= minSecretEntropyBits;
  }
}
