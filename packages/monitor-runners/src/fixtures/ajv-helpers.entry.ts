import { ajvRuntimeHelpers } from '../constants/ajv-runtime-helpers.constant.js';
import { createPrecompiledValidators } from './monitor-data.mjs';

/**
 * A Workers entry wired as 1031's will be: it passes the bundled Ajv helpers to the data module's validator factory, so
 * a spec can call the validator the runtime built.
 */
export default {
  validateCheckFile: createPrecompiledValidators(ajvRuntimeHelpers),
};
