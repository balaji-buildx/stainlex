import {
  alwaysRedactedHeaders,
  redactedHeaderPlaceholder,
  redactionMinLength,
} from '../constants/redaction.constant.js';
import type { IRedactionSet } from '../interfaces/i-redaction-set.js';

/** Characters that mean something in a regular expression and must be escaped to match literally. */
const regexSpecialCharacters = /[.*+?^${}()|[\]\\]/g;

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
   * Replaces each secret in a text by `{{env.NAME}}`, in one pass.
   *
   * @remarks
   * Besides the raw value, its JSON-escaped form (with and without `\/` for `/`) and its URL-encoded form are
   * matched, so a response that echoes the secret escaped or encoded does not leak it. All forms are tried longest
   * first in one alternation, so an inserted placeholder is never scanned again.
   *
   * @param text - the text to print or send.
   * @param set - the secrets to remove.
   * @returns the text with no secret value, escaped or encoded, in it.
   */
  redact(text: string, set: IRedactionSet): string {
    const nameByForm = this.mapFormsToNames(set);
    if (nameByForm.size === 0) {
      return text;
    }
    const alternation = [...nameByForm.keys()]
      .sort((a, b) => b.length - a.length)
      .map((form) => form.replace(regexSpecialCharacters, '\\$&'))
      .join('|');
    return text.replace(new RegExp(alternation, 'g'), (form) => `{{env.${nameByForm.get(form)}}}`);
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

  /** Each match form of each secret, mapped to the secret's name; the first secret wins an equal form. */
  private mapFormsToNames(set: IRedactionSet): Map<string, string> {
    const nameByForm = new Map<string, string>();
    for (const secret of set.secrets) {
      const jsonEscaped = JSON.stringify(secret.value).slice(1, -1);
      const forms = [
        secret.value,
        jsonEscaped,
        jsonEscaped.replaceAll('/', '\\/'),
        encodeURIComponent(secret.value),
      ];
      for (const form of forms) {
        if (!nameByForm.has(form)) {
          nameByForm.set(form, secret.name);
        }
      }
    }
    return nameByForm;
  }
}
