import type { INestedTypeNameModel } from '../interfaces/i-nested-type-name-model.js';

/**
 * The nested name of an object that takes a named type's own name, as an empty whole body takes its
 * params type's or an inline page item its response's: no parents, its path its name alone, and an
 * inline root (F7).
 *
 * @param name - the named type's name.
 * @returns the nested name.
 */
export const toRootNestedName = (name: string): INestedTypeNameModel => ({
  parentNames: [],
  name,
  pathNames: [name],
  isComponentRoot: false,
});
