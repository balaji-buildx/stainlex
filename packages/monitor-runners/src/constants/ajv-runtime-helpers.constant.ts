import ucs2lengthModule from 'ajv/dist/runtime/ucs2length.js';
import fastDeepEqual from 'fast-deep-equal';

import type { IAjvRuntimeHelpers } from '../interfaces/i-ajv-runtime-helpers.js';

/**
 * The Ajv runtime helpers each runtime entry bundles and passes to its data module's validator factory (M16 spike
 * 1002).
 *
 * @remarks
 * `ucs2length` is the `default` export of Ajv's CommonJS module, which is what Ajv's standalone code reads. `equal` is
 * `fast-deep-equal` itself: `ajv/dist/runtime/equal` re-exports it as its `default`, under a published type that is not
 * callable, so the package is imported directly, at the version Ajv resolves.
 */
export const ajvRuntimeHelpers: IAjvRuntimeHelpers = {
  ucs2length: ucs2lengthModule.default,
  equal: fastDeepEqual,
};
