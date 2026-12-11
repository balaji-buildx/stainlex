import type { ISlackField } from './i-slack-field.js';

/**
 * One Slack legacy attachment of an incoming-webhook body: a check's card, or the closing `…and <n> more` line (F48,
 * design §6).
 *
 * @remarks
 * Only keys Slack's legacy attachment format defines; `mrkdwn_in` names the attachment parts Slack parses as mrkdwn.
 */
export interface ISlackAttachment {
  /** The bar's colour as `#RRGGBB`. */
  color: string;
  /** The card's title, `<label>: <check>`; absent on the closing line. */
  title?: string;
  /** The failure detail of a failed card, or the closing line's text. */
  text?: string;
  /** The card's two-column fields; absent on the closing line. */
  fields?: ISlackField[];
  /** The parts Slack reads as mrkdwn: `text` on a failed card. */
  mrkdwn_in?: string[];
}
