import type { ISlackAttachment } from './i-slack-attachment.js';

/** One recorded Slack webhook body, the part a spec reads. */
export interface ISlackBody {
  /** The message's cards. */
  attachments: ISlackAttachment[];
}
