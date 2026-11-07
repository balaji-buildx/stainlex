/**
 * The fixed part of the `#selectHelpers` member `ClientAuthHeaderService` writes, after its table
 * of schemes: the first satisfiable alternative, each picked helper with what the alternative asks
 * of its scheme (protocol task 45, so an OAuth2 helper reads its scopes from the alternative picked),
 * or the pre-send error (protocol task 42; the selection order and the wording are UNCONFIRMED, D38). `buildSelectHelpersMember` adds the error,
 * which names the client's error class.
 *
 * @remarks
 * The runtime's `client-base.ts` holds the same statements in its stand-in `#selectHelpers`, which
 * must stay valid TypeScript in the shipped SDK shape, so the two cannot share one source.
 * `select-helpers-body.constant.spec.ts` compares them, whitespace-normalised, so neither drifts.
 */
export const selectHelpersBody = [
  'const security = opts.__security;',
  'if (security === undefined) {',
  'return new Map(Object.values(schemes).flatMap((scheme) => scheme === undefined ? [] : [[scheme.helper, true] as const]));',
  '}',
  'const choices: string[] = [];',
  'for (const alternative of [security].flat()) {',
  'const entries = Object.entries(alternative);',
  'const picked = entries.flatMap(([key, requirement]) => {',
  'const scheme = Object.prototype.hasOwnProperty.call(schemes, key) ? schemes[key] : undefined;',
  'return scheme === undefined ? [] : [{ ...scheme, requirement }];',
  '});',
  'if (picked.length < entries.length) {',
  'continue;',
  '}',
  'if (picked.every(({ options }) => Object.values(options).every(Boolean))) {',
  'return new Map(picked.map(({ helper, requirement }) => [helper, requirement] as const));',
  '}',
  "choices.push(picked.flatMap(({ options }) => Object.keys(options)).join(' and '));",
  '}',
].join('\n');
