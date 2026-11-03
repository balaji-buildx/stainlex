/**
 * The values `client_settings.opts.<name>.auth.role` accepts (F11): which part of a security scheme's
 * credentials an option supplies. The config schema, the typed option and the SDK model's role map
 * all read this one list.
 */
export const credentialRoleNames = [
  'value',
  'username',
  'password',
  'client_id',
  'client_secret',
] as const;
