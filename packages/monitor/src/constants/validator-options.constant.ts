import type { Options } from 'ajv';

/**
 * The Ajv options the monitor's own file schemas (check file, environments file, state) compile with, at run time and
 * at bundle time alike.
 */
export const documentValidatorOptions: Options = { allErrors: true, allowUnionTypes: true };

/**
 * The Ajv options a response schema compiles with, at run time and at bundle time alike: strict mode off because specs
 * carry OpenAPI-only keywords (`example`, `xml`, `components` on the root) and formats Ajv does not know; every error
 * collected so a failure can name the first three. `discriminator` is removed by the translator, not enabled here.
 */
export const responseValidatorOptions: Options = { strict: false, allErrors: true, logger: false };
