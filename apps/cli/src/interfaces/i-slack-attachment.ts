import type { ISlackField } from './i-slack-field.js';

/** One attachment of a Slack message: the card, the part a spec reads. */
export interface ISlackAttachment {
  /** The card's fields. */
  fields: ISlackField[];
}
