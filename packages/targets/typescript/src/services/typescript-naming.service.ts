import { defaultInitialisms } from '../constants/default-initialisms.constant.js';

/** Splits a config or wire name into words: snake_case, kebab-case, dots or spaces. */
const wordSeparatorPattern = /[^A-Za-z0-9]+/;

/** A name usable as a bare TypeScript property key or identifier. */
const identifierPattern = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Cases the SDK model's snake_case names in TypeScript's idiom, the way Stainless SDKs spell them.
 *
 * @remarks
 * The SDK model leaves resource, method, option and parameter names in their config or wire spelling
 * for each target writer to case (F7). Initialisms are upper-cased everywhere except as the first
 * word of a camelCase name: `account_id` is `accountID`, `api_key` is `apiKey`.
 */
export class TypeScriptNamingService {
  /**
   * Cases a name for a variable, method, argument or client property.
   *
   * @param name - a snake_case name, for example `account_id`.
   * @returns the camelCase name: `accountID`.
   */
  toCamelCase(name: string): string {
    const [first = '', ...rest] = this.splitWords(name);
    const firstWord = defaultInitialisms.has(first.toLowerCase())
      ? first.toLowerCase()
      : `${first.charAt(0).toLowerCase()}${first.slice(1)}`;
    return [firstWord, ...rest.map((word) => this.capitalise(word))].join('');
  }

  /**
   * Cases a name for a class.
   *
   * @param name - a snake_case name, for example `account_holders`.
   * @returns the PascalCase name: `AccountHolders`.
   */
  toPascalCase(name: string): string {
    return this.splitWords(name)
      .map((word) => this.capitalise(word))
      .join('');
  }

  /**
   * Names the file a resource is written to, without its extension.
   *
   * @param name - a snake_case resource name, for example `account_holders`.
   * @returns the kebab-case file name: `account-holders`.
   */
  toFileName(name: string): string {
    return this.splitWords(name)
      .map((word) => word.toLowerCase())
      .join('-');
  }

  /**
   * Spells a name as words for prose, such as a placeholder value in an error message.
   *
   * @param name - a snake_case name, for example `api_key`.
   * @returns the words, capitalised: `API Key`.
   */
  toTitleWords(name: string): string {
    return this.splitWords(name)
      .map((word) => this.capitalise(word))
      .join(' ');
  }

  /**
   * Writes a wire name as a property key, quoting it only when it is not a valid identifier.
   *
   * @param wireName - the name on the wire, for example `account_id` or `x-request-id`.
   * @returns the key as it appears in an interface: `account_id`, `'x-request-id'`.
   * @remarks
   * Model and params properties keep their wire casing in TypeScript (F21, idioms).
   */
  toPropertyKey(wireName: string): string {
    return identifierPattern.test(wireName) ? wireName : `'${wireName.replace(/'/g, "\\'")}'`;
  }

  /**
   * Splits a name into its non-empty words.
   */
  private splitWords(name: string): string[] {
    return name.split(wordSeparatorPattern).filter((word) => word !== '');
  }

  /**
   * Upper-cases an initialism, and capitalises any other word.
   */
  private capitalise(word: string): string {
    const lowerCased = word.toLowerCase();
    if (defaultInitialisms.has(lowerCased)) {
      return lowerCased.toUpperCase();
    }
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  }
}
