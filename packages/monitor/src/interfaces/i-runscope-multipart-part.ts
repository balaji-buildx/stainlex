/**
 * One part of a step's `multipart_form` (raw 10 section 1.4 names the key; the part's keys are UNCONFIRMED).
 */
export interface IRunscopeMultipartPart {
  /** The part's field name. UNCONFIRMED. */
  name?: string;
  /** The part's value. UNCONFIRMED. */
  value?: string;
}
