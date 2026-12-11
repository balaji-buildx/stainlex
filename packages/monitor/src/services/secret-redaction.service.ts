import {
  alwaysRedactedHeaders,
  redactedHeaderPlaceholder,
  redactionMinLength,
} from '../constants/redaction.constant.js';
import type { IRedactionSet } from '../interfaces/i-redaction-set.js';

/**
 * Removes secret environment values from anything the monitor prints or sends: Slack bodies, reports and
 * response excerpts (design §4).
 */
export class SecretRedactionService {
  /**
   * Builds the set of values to redact.
   *
   * @param environment - the environment core passes in.
   * @param names - the environment names that hold secrets.
   * @returns the secrets of `redactionMinLength` or more characters, longest value first (equal lengths keep the
   *   order of `names`). A name the environment lacks, or a shorter value, is left out.
   */
  buildRedactionSet(
    environment: Readonly<Record<string, string>>,
    names: readonly string[],
  ): IRedactionSet {
    const secrets = [...new Set(names)]
      .filter((name) => Object.hasOwn(environment, name))
      .map((name) => ({ name, value: environment[name] ?? '' }))
      .filter((secret) => secret.value.length >= redactionMinLength)
      .sort((a, b) => b.value.length - a.value.length);
    return { secrets };
  }

  /**
   * Replaces each secret value in a text by `{{env.NAME}}`, longest value first.
   *
   * @param text - the text to print or send.
   * @param set - the secrets to remove.
   * @returns the text with no secret value in it.
   */
  redact(text: string, set: IRedactionSet): string {
    return set.secrets.reduce(
      (redacted, secret) => redacted.replaceAll(secret.value, `{{env.${secret.name}}}`),
      text,
    );
  }

  /**
   * Renders headers for a report: `Authorization`, `Cookie` and `Set-Cookie` values (any name case) become
   * `[redacted]`, and every other value is redacted against the set.
   *
   * @param headers - the headers as sent or received.
   * @param set - the secrets to remove.
   * @returns the headers, with the names as given.
   */
  renderHeaders(
    headers: Readonly<Record<string, string>>,
    set: IRedactionSet,
  ): Record<string, string> {
    return Object.fromEntries(
      Object.entries(headers).map(([name, value]) => [
        name,
        alwaysRedactedHeaders.includes(name.toLowerCase())
          ? redactedHeaderPlaceholder
          : this.redact(value, set),
      ]),
    );
  }
}
