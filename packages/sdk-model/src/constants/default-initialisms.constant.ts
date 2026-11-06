/**
 * The words Stainless writes fully upper-case inside a camelCase or PascalCase name, so `account_id`
 * becomes `accountID` and `base_url` becomes `baseURL` (F7, casing).
 *
 * @remarks
 * The documented default initialism set, in its documented order. `custom_casings` adds or removes
 * entries; the result is `ICasingModel.initialisms`, which every namer reads instead of this list.
 * The first word of a camelCase name stays lower-case (`api_key` becomes `apiKey`), as in Stainless
 * SDKs.
 */
export const defaultInitialisms: readonly string[] = [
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
];
