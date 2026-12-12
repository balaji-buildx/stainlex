/**
 * One field of a Slack legacy attachment (F48, design §6): a small title and value, two to a row when `short`.
 */
export interface ISlackField {
  /** The field's heading, such as `Status`. */
  title: string;
  /** The field's text. */
  value: string;
  /** Whether Slack may place the field beside another; every card field is. */
  short: boolean;
}
