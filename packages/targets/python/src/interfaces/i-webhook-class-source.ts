/**
 * What one webhooks resource class is written from, the same for the sync class and its async twin.
 */
export interface IWebhookClassSource {
  /** The config's method name, which the verifying, untyped method is written under: `unwrap`. */
  unwrapName: string;
  /** The client option the signing key is read from when no `secret` argument is given. */
  secretOption: string;
  /** The client's name, which the docstrings say sent the payload (`L resources/webhooks.py:30,41@a345491`). */
  clientName: string;
  /** The package's base error, raised when the `standardwebhooks` extra is not installed. */
  errorClass: string;
  /** What to install for the extra, `<project>[<extra>]`. */
  install: string;
}
