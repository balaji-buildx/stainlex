import { ExtensionShape } from '../enums/extension-shape.enum.js';
import type { IExtensionShapeRule } from '../interfaces/i-extension-shape-rule.js';

/**
 * The check and the wording for each extension shape.
 *
 * @remarks
 * Only the JSON kind is checked here. What the value means (a language name, a `res.model` path) is
 * the owner's to judge when it honours the extension.
 */
export const extensionShapeRules: Readonly<Record<ExtensionShape, IExtensionShapeRule>> = {
  [ExtensionShape.boolean]: {
    description: 'true or false',
    isSatisfiedBy: (value) => typeof value === 'boolean',
  },
  [ExtensionShape.string]: {
    description: 'a string',
    isSatisfiedBy: (value) => typeof value === 'string',
  },
  [ExtensionShape.trueLiteral]: { description: 'true', isSatisfiedBy: (value) => value === true },
  [ExtensionShape.object]: {
    description: 'a mapping',
    isSatisfiedBy: (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
  },
  [ExtensionShape.array]: {
    description: 'a sequence',
    isSatisfiedBy: (value) => Array.isArray(value),
  },
  [ExtensionShape.objectOrArray]: {
    description: 'a mapping or a sequence',
    isSatisfiedBy: (value) => typeof value === 'object' && value !== null,
  },
  [ExtensionShape.stringArray]: {
    description: 'a sequence of strings',
    isSatisfiedBy: (value) =>
      Array.isArray(value) && value.every((item: unknown) => typeof item === 'string'),
  },
  [ExtensionShape.nameOrFalse]: {
    description: 'a name or false',
    isSatisfiedBy: (value) => value === false || (typeof value === 'string' && value !== ''),
  },
};
