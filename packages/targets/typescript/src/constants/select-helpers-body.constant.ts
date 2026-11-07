/**
 * The fixed part of the `#selectHelpers` member `ClientAuthHeaderService` writes, after its table
 * of schemes: the first satisfiable alternative, or the pre-send error (protocol task 42; the
 * selection order and the wording are UNCONFIRMED, D38). `buildSelectHelpersMember` adds the error,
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
  'return Object.values(schemes).flatMap((scheme) => (scheme === undefined ? [] : [scheme.helper]));',
  '}',
  'const choices: string[] = [];',
  'for (const alternative of [security].flat()) {',
  'const keys = Object.keys(alternative);',
  'const picked = keys.flatMap((key) => (Object.prototype.hasOwnProperty.call(schemes, key) ? schemes[key] : undefined) ?? []);',
  'if (picked.length < keys.length) {',
  'continue;',
  '}',
  'if (picked.every(({ options }) => Object.values(options).every(Boolean))) {',
  'return picked.map(({ helper }) => helper);',
  '}',
  "choices.push(picked.flatMap(({ options }) => Object.keys(options)).join(' and '));",
  '}',
].join('\n');
