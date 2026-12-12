// Stands in for a bundle's data module (task 1011), which the runtimes import and never bundle.
export const target = 'cloudflare-workers';

/**
 * Stands in for the validator factory 1011 emits: Ajv's standalone code with each
 * `require("ajv/dist/runtime/<name>").default` read from the helpers the runtime entry passes in.
 *
 * @param {import('../interfaces/i-ajv-runtime-helpers.js').IAjvRuntimeHelpers} helpers the bundled Ajv helpers
 * @returns {(name: string, tags: readonly string[]) => boolean} a validator: a name of at most two code points, and
 *   the tags `a`, `b`
 */
export function createPrecompiledValidators(helpers) {
  const func2 = helpers.ucs2length;
  const func0 = helpers.equal;
  return (name, tags) => func2(name) <= 2 && func0(tags, ['a', 'b']);
}
