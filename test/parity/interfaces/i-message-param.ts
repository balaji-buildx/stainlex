/**
 * One input message of `messages.create`, in its simplest form.
 */
export interface IMessageParam {
  /** Who wrote it. */
  role: 'user' | 'assistant';
  /** Its text. */
  content: string;
}
