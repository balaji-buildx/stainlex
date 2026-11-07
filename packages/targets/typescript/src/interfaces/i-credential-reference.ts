/**
 * How the client's code reads one credential a security scheme sends (F11).
 */
export interface ICredentialReference {
  /**
   * The client option that holds the credential, as the client names it, for example `apiKey`: the
   * name the pre-send error tells a caller to set (protocol task 42).
   */
  optionName: string;
  /** The member that holds the credential, for example `this.apiKey`. */
  reference: string;
  /** Whether the option is required: `false` when it may be `null`, so nothing is sent for it. */
  isRequired: boolean;
}
