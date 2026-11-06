/**
 * One `custom_casings` override: how one term renders, in place of the generator's default (F7).
 *
 * @remarks
 * Every spelling is `null` when the entry does not give it, so the default applies. The
 * `{singular, plural}` form becomes one override for the term, whose `singular` and `plural` name the
 * two forms' snake_case words, plus one override per form word carrying that form's casings.
 */
export interface ICustomCasingModel {
  /** The term, in lower-case snake_case, for example `acme` or `fine_tune`. */
  word: string;
  /** The term in snake_case, or `null` for the default. */
  snake: string | null;
  /** The term in PascalCase, and as a later word of a camelCase name, or `null` for the default. */
  pascal: string | null;
  /** The term as spaced Capital Words, or `null` for the default. */
  capital: string | null;
  /** The term as the first word of a camelCase name, or `null` for the default. */
  camel: string | null;
  /** The snake_case word of the term's singular form, or `null` when the entry gives none. */
  singular: string | null;
  /** The snake_case word of the term's plural form, or `null` when the entry gives none. */
  plural: string | null;
}
