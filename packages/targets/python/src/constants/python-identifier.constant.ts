import { pythonKeywords } from './python-keywords.constant.js';

/** A snake_case Python identifier: what the skeleton writes a config or wire name as, unchanged. */
const snakeCaseIdentifierPattern = /^[a-z_][a-z0-9_]*$/;

/**
 * Says whether a name can be written into Python source as it is: a snake_case identifier that is no
 * keyword. The skeleton converts no name, so any other is refused rather than renamed.
 *
 * @param name - a config or wire name.
 * @returns `true` when it is written unchanged.
 */
export function isWritablePythonName(name: string): boolean {
  return snakeCaseIdentifierPattern.test(name) && !pythonKeywords.includes(name);
}

/**
 * Turns a PascalCase type name into the snake_case module name its file takes (`types/` holds one
 * snake_case file per model: `wiki/03-stainless-reference/python-output-observed-v1.md`, topic 1).
 *
 * @param typeName - the type's name, such as `CardDetail`.
 * @returns the module name, such as `card_detail`.
 */
export function toModuleName(typeName: string): string {
  return typeName.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}
