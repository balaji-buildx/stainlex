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
