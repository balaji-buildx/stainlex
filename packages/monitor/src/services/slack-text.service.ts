import type { IRedactionSet } from '../interfaces/i-redaction-set.js';
import { SecretRedactionService } from './secret-redaction.service.js';

/**
 * Makes one string from a user, a server or the environment safe to place in a Slack message (design §6).
 *
 * @remarks
 * Each string is cleaned on its own as the message is built, so redaction can never touch the body's JSON syntax.
 */
export class SlackTextService {
  constructor(private readonly redactor: SecretRedactionService = new SecretRedactionService()) {}

  /**
   * Removes secrets from a string, then escapes it for Slack mrkdwn.
   *
   * @remarks
   * Slack reads `<…>` as a link or a mention such as `<!channel>`, so `&`, `<` and `>` become `&amp;`, `&lt;` and
   * `&gt;`. Redaction runs first; its `{{env.NAME}}` placeholder holds none of the three.
   *
   * @param text - a check name, label, environment, excerpt, assertion text, reason or path.
   * @param set - the secrets to remove.
   * @returns the string, safe to interpolate into a message's text, title or a field's value.
   */
  sanitize(text: string, set: IRedactionSet): string {
    return this.redactor
      .redact(text, set)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  /**
   * Removes secrets from a URL or path the renderer places inside its own `<url|label>` link markup, which is not
   * escaped.
   *
   * @param text - the URL.
   * @param set - the secrets to remove.
   * @returns the text with no secret value.
   */
  redactOnly(text: string, set: IRedactionSet): string {
    return this.redactor.redact(text, set);
  }
}
