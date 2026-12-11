import {
  credentialShapePattern,
  jwtShapePattern,
  minSecretEntropyBits,
  minSecretLength,
  prefixedTokenShapePattern,
  secretNamePattern,
} from '../constants/secret-shape.constant.js';

/**
 * Tells what looks like a secret, by its name or by its text.
 *
 * @remarks
 * The one definition: the loader warns on what it finds (`Monitor/LiteralSecret`), and the Runscope importer moves
 * the same values to `{{env.NAME}}`, so the two never disagree.
 */
export class SecretShapeService {
  /**
   * Tells whether a key, header or variable name holds a secret.
   *
   * @param name - the name as written.
   * @returns `true` when it contains `auth`, `token`, `secret`, `password`, `key`, `cookie`, `session` or
   *   `signature`, in any case.
   */
  isSecretName(name: string): boolean {
    return secretNamePattern.test(name);
  }

  /**
   * Tells whether a literal's text has a secret's shape.
   *
   * @param value - the text, with no template in it.
   * @returns `true` for a `Bearer` or `Basic` credential, a JWT, a prefixed API token, or a single run of 20 or
   *   more characters with 4.0 or more bits of entropy per character.
   */
  isSecretValue(value: string): boolean {
    return (
      credentialShapePattern.test(value) ||
      jwtShapePattern.test(value) ||
      prefixedTokenShapePattern.test(value) ||
      this.isHighEntropy(value)
    );
  }

  /** A long run of non-blank characters whose Shannon entropy is at or above the threshold. */
  private isHighEntropy(value: string): boolean {
    if (value.length < minSecretLength || /\s/.test(value)) {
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
