/** Splits a config name into words: snake_case, kebab-case or spaces. */
const wordSeparatorPattern = /[^A-Za-z0-9]+/;

/** Endings that look plural but are already singular (`status`, `business`, `analysis`). */
const singularEndingPattern = /(?:ss|us|is)$/;

/** Plural endings that drop `es` rather than `s` (`addresses`, `boxes`, `batches`, `wishes`). */
const esPluralPattern = /(?:ss|x|ch|sh)es$/;

/**
 * Names the types of the SDK model: model names, params type names and the client class name.
 *
 * @remarks
 * Naming types is the normaliser's job (F7), so type names reach the SDK model already PascalCase
 * and every target writer uses them as they are. Resource, method and parameter names are left in
 * their config or wire spelling, for each target writer to case in its own idiom.
 *
 * This is the only place a resource name is singularised (`accounts` becomes `Account`). Stainless's
 * exact derivation is UNCONFIRMED (F7, inferred names); the rule here reproduces the observed
 * `CompletionCreateParams` for `completions`. The default initialisms (`id`, `api`, …) and
 * `custom_casings` are not applied to type names yet: M0 does not honour `custom_casings`.
 */
export class ModelNamingService {
  /**
   * Names the params type of a method.
   *
   * @param resourceName - the resource's snake_case config name, for example `accounts`.
   * @param methodName - the method's snake_case config name, for example `create`.
   * @returns the singular resource, the method and `Params`, PascalCase: `AccountCreateParams`.
   */
  resolveParamsTypeName(resourceName: string, methodName: string): string {
    const resourceTypeName = this.resolveTypeName(this.singularise(resourceName));
    return `${resourceTypeName}${this.resolveTypeName(methodName)}Params`;
  }

  /**
   * Names a type after a config name.
   *
   * @param configName - a snake_case (or kebab-case) name, for example `card_program` or `acme`.
   * @returns the name in PascalCase: `CardProgram`, `Acme`.
   */
  resolveTypeName(configName: string): string {
    return configName
      .split(wordSeparatorPattern)
      .filter((word) => word !== '')
      .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
      .join('');
  }

  /**
   * Makes the last word of a snake_case name singular.
   */
  private singularise(name: string): string {
    if (name.endsWith('ies')) {
      return `${name.slice(0, -'ies'.length)}y`;
    }
    if (esPluralPattern.test(name)) {
      return name.slice(0, -'es'.length);
    }
    if (name.endsWith('s') && !singularEndingPattern.test(name)) {
      return name.slice(0, -'s'.length);
    }
    return name;
  }
}
