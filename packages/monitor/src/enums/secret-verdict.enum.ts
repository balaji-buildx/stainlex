/** Whether an imported literal is a secret, and why (design §11, decision U-6). */
export enum SecretVerdict {
  /** Not a secret: kept as written. Empty text and any text holding a `{{…}}` template are always plain. */
  plain = 'plain',
  /** Its key, header or variable name is secret-shaped (`Authorization`, `api_key`, `password`…). */
  secretName = 'secretName',
  /** Its text is secret-shaped: a credential, a JWT, a prefixed token or a high-entropy string. */
  secretValue = 'secretValue',
}
