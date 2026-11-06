import type { JsonValue } from '@stainlex/config';

import type { IExtensionShapeRule } from '../interfaces/i-extension-shape-rule.js';
import {
  booleanRule,
  deprecatedRule,
  languageListRule,
  skipRule,
  stringRule,
} from './model-extension-key-rules.constant.js';

/**
 * The keys the object form of `x-stainless-method` takes, and the shape of each value (F8): `path`,
 * then the keys of a `resources.<r>.methods.<name>` object that the SDK model reads.
 *
 * @remarks
 * Shapes follow the method object of the config schema (`resources-config.schema.ts`). A method
 * key not listed here is still a documented key: it is reported as not yet honoured, as in the
 * config, unless it is one of `boundMethodKeys`.
 */
export const methodExtensionKeyRules: Readonly<Record<string, IExtensionShapeRule>> = {
  path: stringRule,
  skip: skipRule,
  only: languageListRule,
  deprecated: deprecatedRule,
  document: booleanRule,
  positional_params: {
    description: 'a list of strings',
    isSatisfiedBy: (value) =>
      Array.isArray(value) && value.every((item: JsonValue) => typeof item === 'string'),
  },
  unwrap_response: {
    description: 'a string or a boolean',
    isSatisfiedBy: (value) => typeof value === 'string' || typeof value === 'boolean',
  },
  body_param_name: stringRule,
  paginated: {
    description: 'a boolean or a scheme name',
    isSatisfiedBy: (value) => typeof value === 'string' || typeof value === 'boolean',
  },
};

/**
 * The method keys an `x-stainless-method` cannot take, because the annotation binds the operation it
 * sits on as an `http` method: another `endpoint`, an alias's `to`, and a `type` other than `http`
 * (UNCONFIRMED, D38: S1 says only that the object takes "any method config key").
 */
export const boundMethodKeys: readonly string[] = ['endpoint', 'to', 'type'];
