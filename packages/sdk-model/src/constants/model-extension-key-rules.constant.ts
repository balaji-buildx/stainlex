import { type JsonValue, languageNames } from '@stainlex/config';

import type { IExtensionShapeRule } from '../interfaces/i-extension-shape-rule.js';

/** The rule of a key whose value is a string. */
export const stringRule: IExtensionShapeRule = {
  description: 'a string',
  isSatisfiedBy: (value) => typeof value === 'string',
};

/** The rule of a key whose value is `true` or `false`. */
export const booleanRule: IExtensionShapeRule = {
  description: 'true or false',
  isSatisfiedBy: (value) => typeof value === 'boolean',
};

/** The rule of a key whose value is a list of the languages a `skip` or `only` names. */
export const languageListRule: IExtensionShapeRule = {
  description: 'a list of languages',
  isSatisfiedBy: (value) =>
    Array.isArray(value) &&
    value.every((item: JsonValue) => typeof item === 'string' && languageNames.includes(item)),
};

/** The rule of a `deprecated` key: a message, or a mapping of language to message. */
export const deprecatedRule: IExtensionShapeRule = {
  description: 'a string, or a mapping of language to string',
  isSatisfiedBy: (value) =>
    typeof value === 'string' ||
    (typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      Object.values(value).every((message) => typeof message === 'string')),
};

/** The rule of a `skip` key: `true`, `false` or a list of languages. */
export const skipRule: IExtensionShapeRule = {
  description: 'true, false or a list of languages',
  isSatisfiedBy: (value) => typeof value === 'boolean' || languageListRule.isSatisfiedBy(value),
};

/**
 * The keys the object form of `x-stainless-model` takes, and the shape of each value (F8): `path`,
 * then the keys of a `resources.<r>.models.<name>` object other than `openapi_uri`, which the schema
 * the extension sits on replaces.
 *
 * @remarks
 * Shapes follow the model object of the config schema (`resources-config.schema.ts`). A key not
 * listed here is not a key of the extension.
 */
export const modelExtensionKeyRules: Readonly<Record<string, IExtensionShapeRule>> = {
  path: stringRule,
  type: {
    description: 'model or alias',
    isSatisfiedBy: (value) => value === 'model' || value === 'alias',
  },
  to: stringRule,
  param_model: stringRule,
  force_generation: booleanRule,
  force_params_generation: booleanRule,
  deduplicate: {
    description: 'a list of strings',
    isSatisfiedBy: (value) =>
      Array.isArray(value) && value.every((item: JsonValue) => typeof item === 'string'),
  },
  deprecated: deprecatedRule,
  skip: skipRule,
  only: languageListRule,
};

/**
 * The keys of the `x-stainless-model` object form that the SDK model does not read yet, as their
 * config counterparts under `resources.<r>.models.<name>` are not: reported, never dropped (P1).
 */
export const notYetHonouredModelExtensionKeys: readonly string[] = [
  'deduplicate',
  'force_params_generation',
];
