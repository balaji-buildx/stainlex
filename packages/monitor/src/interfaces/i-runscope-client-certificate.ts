/**
 * An environment's `client_certificate` (raw 10 section 1.2 names the key; its keys are UNCONFIRMED).
 */
export interface IRunscopeClientCertificate {
  /** The certificate, PEM. UNCONFIRMED. */
  certificate?: string;
  /** The private key, PEM. UNCONFIRMED. */
  private_key?: string;
}
