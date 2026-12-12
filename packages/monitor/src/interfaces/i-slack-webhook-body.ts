import type { ISlackAttachment } from './i-slack-attachment.js';

/**
 * The JSON body POSTed to one Slack incoming webhook (F48, design §6): a top line and one attachment per check.
 */
export interface ISlackWebhookBody {
  /** The top line, then the missed-run and invalid-file lines; LF line breaks, Slack mrkdwn. */
  text: string;
  /** One card per check, failed first, then name order, and a closing `…and <n> more` line when cards were cut. */
  attachments: ISlackAttachment[];
}
