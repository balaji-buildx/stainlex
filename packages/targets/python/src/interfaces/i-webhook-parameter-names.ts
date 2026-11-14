/**
 * The Python parameter names of a written webhook method's three arguments, declared once so the
 * render and the conformance name map cannot drift apart.
 */
export interface IWebhookParameterNames {
  /** The signed body, `payload`. */
  payload: string;
  /** The signature headers, `headers`. */
  headers: string;
  /** The per-call signing key, `secret`. */
  secret: string;
}
