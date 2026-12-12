import { ajvRuntimeHelpers } from '../constants/ajv-runtime-helpers.constant.js';
import { createPrecompiledValidators, files } from '../monitor-data.mjs';

/**
 * A Workers entry that reads a real bundle's data module as 1031's will: the typed exports of `monitor-data.d.mts`,
 * and the validators built with the bundled Ajv helpers.
 */
export default {
  files,
  validators: createPrecompiledValidators(ajvRuntimeHelpers),
};
