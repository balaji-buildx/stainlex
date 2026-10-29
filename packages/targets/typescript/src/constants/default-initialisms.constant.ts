/**
 * The words Stainless writes fully upper-case inside a camelCase or PascalCase name, so `account_id`
 * becomes `accountID` and `base_url` becomes `baseURL` (F7, casing).
 *
 * @remarks
 * The documented default initialism set. `custom_casings` can add or remove entries, but M0 does not
 * honour it, so this set applies unchanged. The first word of a camelCase name stays lower-case
 * (`api_key` becomes `apiKey`), as in Stainless SDKs.
 */
export const defaultInitialisms: ReadonlySet<string> = new Set([
  '3ds',
  'ach',
  'acl',
  'ai',
  'api',
  'ats',
  'cpu',
  'crm',
  'db',
  'dns',
  'e2e',
  'eeoc',
  'gb',
  'gpu',
  'hd',
  'hris',
  'html',
  'http',
  'https',
  'id',
  'ip',
  'iso',
  'jsonl',
  'kb',
  'kyb',
  'kyc',
  'lfs',
  'mb',
  'mp3',
  'mp4',
  'nft',
  'saml',
  'sdk',
  'sku',
  'sms',
  'ss',
  'ssh',
  'sso',
  'url',
]);
