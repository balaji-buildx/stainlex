import type { ICasingConfig, ICustomCasingConfig, IStainlessConfig } from '@stainlex/config';

import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnosticLocation,
} from '@stainlex/diagnostics';

import { defaultInitialisms } from '../constants/default-initialisms.constant.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { ICasingModel } from '../interfaces/i-casing-model.js';
import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import type { ICustomCasingModel } from '../interfaces/i-custom-casing-model.js';
import type { INestedNamingScope } from '../interfaces/i-nested-naming-scope.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';

/** Splits a config name into words: snake_case, kebab-case or spaces. */
const wordSeparatorPattern = /[^A-Za-z0-9]+/;

/** Endings that look plural but are already singular (`status`, `business`, `analysis`). */
const singularEndingPattern = /(?:ss|us|is)$/;

/** Plural endings that drop `es` rather than `s` (`addresses`, `boxes`, `batches`, `wishes`). */
const esPluralPattern = /(?:ss|x|ch|sh)es$/;

/** The first suffix a clashing nested name gets: `Scope2` (UNCONFIRMED, D38). */
const firstFallbackSuffix = 2;

/** A name that can start a type: a letter, `_` or `$` first. */
const typeStartPattern = /^[A-Za-z_$]/;

/** How the words of a multi-word override term are joined into one: `fine_tune`. */
const termWordJoiner = '_';

/**
 * Names the types of the SDK model and cases words for every namer: model names, params and response
 * type names, the client class name, and the casing a target writer applies to the rest (F7).
 *
 * @remarks
 * Naming types is the normaliser's job (F7), so type names reach the SDK model already PascalCase
 * and every target writer uses them as they are. Resource, method and parameter names are left in
 * their config or wire spelling, for each target writer to case in its own idiom with the same
 * {@link ICasingModel} through {@link toCamelCase}, {@link toPascalCase} and {@link toCapitalWords}.
 *
 * Casing a word: a `custom_casings` override wins, then an initialism is upper-cased, then the first
 * letter is capitalised. A multi-word override term (`fine_tune`) is matched against consecutive
 * words, longest first. This is the only place a resource name is singularised (`accounts` becomes
 * `Account`); Stainless's exact derivation is UNCONFIRMED (F7, inferred names), and an override's
 * `{singular, plural}` pair replaces the rule for its plural word.
 */
export class ModelNamingService {
  /**
   * Reads `custom_casings` into the casing model.
   *
   * @param config - the validated config.
   * @param keyOrder - the config's key order, which the overrides keep.
   * @returns the initialisms and overrides every namer applies.
   */
  buildCasing(config: IStainlessConfig, keyOrder: IConfigKeyOrder): ICasingModel {
    const terms = keyOrder.listChildNames(['custom_casings']);
    const listFlagged = (flag: boolean): string[] =>
      terms
        .filter((term) => {
          const value = config.custom_casings?.[term];
          return typeof value === 'object' && value.initialism === flag;
        })
        .map((term) => this.toTermWord(term));
    const removed = listFlagged(false);
    return {
      initialisms: [
        ...defaultInitialisms.filter((word) => !removed.includes(word)),
        ...listFlagged(true).filter((word) => !defaultInitialisms.includes(word)),
      ],
      overrides: terms.flatMap((term) => {
        const value = config.custom_casings?.[term];
        return value === undefined ? [] : this.toOverrides(this.toTermWord(term), value);
      }),
    };
  }

  /**
   * Names the type prefix of a resource's inferred types.
   *
   * @param resourceNames - the resource's snake_case name, after its ancestors' from the top.
   * @param isStandalone - `standalone_api: true`, which drops the resource and its ancestors.
   * @param isNamespaced - `use_namespace_in_type_names: true`, which keeps the ancestors.
   * @param casing - the SDK's casing.
   * @returns each kept name singular and PascalCase, joined: `Account` for `accounts`, or `''`.
   * @remarks
   * Without `use_namespace_in_type_names: true` only the resource's own name is kept, as in
   * Anthropic's `BatchCreateParams` for `messages.batches` (UNCONFIRMED, D38).
   */
  resolveTypePrefix(
    resourceNames: readonly string[],
    isStandalone: boolean,
    isNamespaced: boolean,
    casing: ICasingModel,
  ): string {
    if (isStandalone) {
      return '';
    }
    const keptNames = isNamespaced ? resourceNames : resourceNames.slice(-1);
    return keptNames
      .map((name) => this.toPascalCase(this.singularise(name, casing), casing))
      .join('');
  }

  /**
   * Names the params type of a method: `<Resource><Method>Params`.
   *
   * @param typePrefix - the resource's type prefix, from {@link resolveTypePrefix}.
   * @param methodName - the method's snake_case config name, for example `create`.
   * @param casing - the SDK's casing.
   * @returns for example `AccountCreateParams`.
   */
  resolveParamsTypeName(typePrefix: string, methodName: string, casing: ICasingModel): string {
    return `${typePrefix}${this.toPascalCase(methodName, casing)}Params`;
  }

  /**
   * Names the response type of a method whose response is not a model: `<Resource><Method>Response`.
   *
   * @param typePrefix - the resource's type prefix, from {@link resolveTypePrefix}.
   * @param methodName - the method's snake_case config name, for example `list`.
   * @param casing - the SDK's casing.
   * @returns for example `AccountListResponse`.
   */
  resolveResponseTypeName(typePrefix: string, methodName: string, casing: ICasingModel): string {
    return `${typePrefix}${this.toPascalCase(methodName, casing)}Response`;
  }

  /**
   * Names a type after a config name.
   *
   * @param configName - a snake_case (or kebab-case) name, for example `card_program` or `api_key`.
   * @param casing - the SDK's casing.
   * @returns the name in PascalCase: `CardProgram`, `APIKey`.
   */
  resolveTypeName(configName: string, casing: ICasingModel): string {
    return this.toPascalCase(configName, casing);
  }

  /**
   * Cases a name in PascalCase: every word cased as a word.
   *
   * @param name - a snake_case name, for example `account_holders`.
   * @param casing - the SDK's casing.
   * @returns `AccountHolders`; `api_key` is `APIKey`.
   */
  toPascalCase(name: string, casing: ICasingModel): string {
    return this.splitTerms(name, casing)
      .map((term) => this.casePascalTerm(term, casing))
      .join('');
  }

  /**
   * Cases a name in camelCase: the first word lower-case, an initialism there included.
   *
   * @param name - a snake_case name, for example `account_id`.
   * @param casing - the SDK's casing.
   * @returns `accountID`; `api_key` is `apiKey`.
   */
  toCamelCase(name: string, casing: ICasingModel): string {
    const [first = '', ...rest] = this.splitTerms(name, casing);
    const firstTerm = this.findOverride(first, casing)?.camel ?? this.caseCamelTerm(first, casing);
    return [firstTerm, ...rest.map((term) => this.casePascalTerm(term, casing))].join('');
  }

  /**
   * Spells a name as spaced Capital Words, for prose.
   *
   * @param name - a snake_case name, for example `api_key`.
   * @param casing - the SDK's casing.
   * @returns `API Key`.
   */
  toCapitalWords(name: string, casing: ICasingModel): string {
    return this.splitTerms(name, casing)
      .flatMap((term) => {
        const capital = this.findOverride(term, casing)?.capital ?? null;
        return capital === null
          ? term.split(termWordJoiner).map((word) => this.casePascalTerm(word, casing))
          : [capital];
      })
      .join(' ');
  }

  /**
   * Starts naming the nested types of one named type.
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param casing - the SDK's casing.
   * @param location - where the named type is declared, for a collision's finding.
   * @param collector - receives `Name/Collision` for a nested name that would clash.
   * @returns the scope `nameNestedType` and `nameNestedProperties` take.
   */
  createNestedScope(
    rootName: string,
    casing: ICasingModel,
    location: IDiagnosticLocation,
    collector: DiagnosticCollector,
  ): INestedNamingScope {
    return {
      parentNames: [rootName],
      casing,
      reportCollision: (parentNames, name, fallback): void => {
        collector.add({
          code: 'Name/Collision',
          severity: DiagnosticSeverity.warning,
          message: `The nested type ${[...parentNames, name].join('.')} would have the name of a sibling or an ancestor, so it is named ${fallback}.`,
          location,
          target: null,
          fix: 'Rename one of the properties.',
        });
      },
    };
  }

  /**
   * Names the inline objects nested in one property of a named type, at every depth (F7: nested
   * types under their parent, `<Parent><Property>`).
   *
   * @param type - the property's type.
   * @param wireName - the property's name, which names an object it holds.
   * @param scope - the names down to the property's owner, the casing and the collision reporter.
   * @param takenNames - the names the owner's other nested types already have, which this one joins.
   * @returns the type with each nested object's `nestedName` set. An array item is named after the
   *   property's singular (`scopes` gives `Scope`; UNCONFIRMED, D38, as OpenAI's
   *   `ChatCompletion.Choice`). A name a sibling or an ancestor already has would make the nested
   *   type clash or be unreachable, so the next free `<name><n>` from 2 is used, with
   *   `Name/Collision`. A map, a union and a name that cannot start a type stay unnamed.
   */
  nameNestedType(
    type: TypeReference,
    wireName: string,
    scope: INestedNamingScope,
    takenNames: string[],
  ): TypeReference {
    if (type.kind === TypeReferenceKind.array) {
      const itemName = this.singularise(wireName, scope.casing);
      return { ...type, items: this.nameNestedType(type.items, itemName, scope, takenNames) };
    }
    const name = this.toPascalCase(wireName, scope.casing);
    const isMap = type.kind === TypeReferenceKind.object && type.properties.length === 0;
    if (type.kind !== TypeReferenceKind.object || isMap || !typeStartPattern.test(name)) {
      return type;
    }
    const uniqueName = this.findFreeNestedName(name, scope.parentNames, takenNames);
    if (uniqueName !== name) {
      scope.reportCollision(scope.parentNames, name, uniqueName);
    }
    takenNames.push(uniqueName);
    return {
      ...type,
      nestedName: { parentNames: scope.parentNames, name: uniqueName },
      properties: this.nameNestedProperties(type.properties, {
        ...scope,
        parentNames: [...scope.parentNames, uniqueName],
      }),
    };
  }

  /**
   * Names the inline objects nested in the properties of a named type.
   *
   * @param properties - the type's properties.
   * @param scope - the names down to the type itself, the casing and the collision reporter.
   * @returns the properties, each with its nested objects named, siblings never alike.
   */
  nameNestedProperties(
    properties: readonly IPropertyModel[],
    scope: INestedNamingScope,
  ): IPropertyModel[] {
    const takenNames: string[] = [];
    return properties.map((property) => ({
      ...property,
      type: this.nameNestedType(property.type, property.wireName, scope, takenNames),
    }));
  }

  /** The name itself when no sibling or ancestor has it, else the first free `<name><n>`. */
  private findFreeNestedName(
    name: string,
    parentNames: readonly string[],
    takenNames: readonly string[],
  ): string {
    let candidate = name;
    for (
      let suffix = firstFallbackSuffix;
      parentNames.includes(candidate) || takenNames.includes(candidate);
      suffix += 1
    ) {
      candidate = `${name}${String(suffix)}`;
    }
    return candidate;
  }

  /**
   * Cases a term as the first word of a camelCase name: an initialism lower-case, a multi-word term
   * as its first word lower-case and the rest PascalCase (`fine_tune` gives `fineTune`).
   */
  private caseCamelTerm(term: string, casing: ICasingModel): string {
    const [first = '', ...rest] = term.split(termWordJoiner);
    const firstWord = casing.initialisms.includes(first.toLowerCase())
      ? first.toLowerCase()
      : `${first.charAt(0).toLowerCase()}${first.slice(1)}`;
    return [firstWord, ...rest.map((word) => this.casePascalTerm(word, casing))].join('');
  }

  /**
   * Splits a name into its terms: its words, with consecutive words that spell a multi-word
   * override term joined into that term.
   */
  private splitTerms(name: string, casing: ICasingModel): string[] {
    const words = name.split(wordSeparatorPattern).filter((word) => word !== '');
    const terms: string[] = [];
    for (let index = 0; index < words.length;) {
      const length = this.matchTermLength(words, index, casing);
      terms.push(
        length === 1
          ? (words[index] ?? '')
          : words
              .slice(index, index + length)
              .join(termWordJoiner)
              .toLowerCase(),
      );
      index += length;
    }
    return terms;
  }

  /** The number of words, from `index`, that the longest matching override term spans; at least 1. */
  private matchTermLength(words: readonly string[], index: number, casing: ICasingModel): number {
    const lowerWords = words.slice(index).map((word) => word.toLowerCase());
    return casing.overrides.reduce((longest, { word }) => {
      const termWords = word.split(termWordJoiner);
      const isMatch = termWords.every((termWord, offset) => lowerWords[offset] === termWord);
      return isMatch && termWords.length > longest ? termWords.length : longest;
    }, 1);
  }

  /** Cases one term for a PascalCase name, or a later word of a camelCase one. */
  private casePascalTerm(term: string, casing: ICasingModel): string {
    const override = this.findOverride(term, casing);
    const pascal = override?.pascal ?? null;
    if (pascal !== null) {
      return pascal;
    }
    if (term.includes(termWordJoiner)) {
      return term
        .split(termWordJoiner)
        .map((word) => this.casePascalTerm(word, casing))
        .join('');
    }
    const lowerCased = term.toLowerCase();
    if (casing.initialisms.includes(lowerCased)) {
      return lowerCased.toUpperCase();
    }
    return `${term.charAt(0).toUpperCase()}${term.slice(1)}`;
  }

  private findOverride(term: string, casing: ICasingModel): ICustomCasingModel | undefined {
    const lowerCased = term.toLowerCase();
    return casing.overrides.find(({ word }) => word === lowerCased);
  }

  /**
   * Makes the last word of a snake_case name singular: an override's plural word becomes its
   * singular word, otherwise the English rule applies.
   */
  private singularise(name: string, casing: ICasingModel): string {
    const overridden = this.singulariseByOverride(name, casing);
    if (overridden !== null) {
      return overridden;
    }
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

  /** Replaces a name's last word by its singular word when an override names it as a plural. */
  private singulariseByOverride(name: string, casing: ICasingModel): string | null {
    const lastWord = name.split(wordSeparatorPattern).at(-1)?.toLowerCase() ?? '';
    const singular = casing.overrides.find(({ plural }) => plural === lastWord)?.singular ?? null;
    return singular === null ? null : `${name.slice(0, -lastWord.length)}${singular}`;
  }

  /** Writes a `custom_casings` key as a lower-case snake_case term. */
  private toTermWord(term: string): string {
    return term
      .split(wordSeparatorPattern)
      .filter((word) => word !== '')
      .join(termWordJoiner)
      .toLowerCase();
  }

  /**
   * Reads one `custom_casings` entry into its overrides: none for an initialism flag alone, one for
   * a casing config or a plain string (the term's spelling, UNCONFIRMED: ruling T4a), and for a
   * `{singular, plural}` pair one for the term plus one per form word that differs from it. A form
   * whose word is the term lends the term its casings, under the entry's own.
   */
  private toOverrides(term: string, value: string | ICustomCasingConfig): ICustomCasingModel[] {
    if (typeof value === 'string') {
      return [{ ...this.toSpellings(term, {}), pascal: value, capital: value }];
    }
    const singular = this.toFormWord(term, value.singular);
    const plural = this.toFormWord(term, value.plural);
    const ownForm = this.findTermForm(term, value);
    const termOverride: ICustomCasingModel = {
      ...this.toSpellings(term, { ...ownForm, ...value }),
      singular,
      plural,
    };
    const { snake, pascal, capital, camel } = termOverride;
    const hasTermSpelling = [snake, pascal, capital, camel, singular, plural].some(
      (spelling) => spelling !== null,
    );
    return [
      ...(hasTermSpelling ? [termOverride] : []),
      ...this.toFormOverride(term, singular, value.singular),
      ...this.toFormOverride(term, plural, value.plural),
    ];
  }

  /** The form of a `{singular, plural}` entry whose word is the term itself, if either is. */
  private findTermForm(term: string, value: ICustomCasingConfig): ICasingConfig | undefined {
    if (this.toFormWord(term, value.singular) === term) {
      return value.singular;
    }
    if (this.toFormWord(term, value.plural) === term) {
      return value.plural;
    }
    return undefined;
  }

  /** The override of a form word that differs from its term, carrying that form's casings. */
  private toFormOverride(
    term: string,
    formWord: string | null,
    form: ICasingConfig | undefined,
  ): ICustomCasingModel[] {
    return formWord === null || formWord === term || form === undefined
      ? []
      : [this.toSpellings(formWord, form)];
  }

  /** The snake_case word of one form of a term: its own `snake`, else the term. */
  private toFormWord(term: string, form: ICasingConfig | undefined): string | null {
    return form === undefined ? null : this.toTermWord(form.snake ?? term);
  }

  /** Builds one override of a word from a casing config, without singular or plural. */
  private toSpellings(word: string, casings: ICasingConfig): ICustomCasingModel {
    return {
      word,
      snake: casings.snake ?? null,
      pascal: casings.pascal ?? null,
      capital: casings.capital ?? null,
      camel: casings.camel ?? null,
      singular: null,
      plural: null,
    };
  }
}
