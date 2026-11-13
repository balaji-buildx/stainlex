import type { ICasingModel, ModelNamingService } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { toModuleName } from '../constants/python-identifier.constant.js';
import { pythonKeywords, reservedTypeNames } from '../constants/python-keywords.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import type { IPythonNameNote } from '../interfaces/i-python-name-note.js';

/** The catalogued code of a name Python does not allow (`diagnostics-catalogue.md`, Note). */
const nameNotAllowedCode = 'Python/NameNotAllowed';

/**
 * Names everything the Python writer declares, so a resource class, a member and a type are spelled
 * once, for the writer, the profile and the layout alike.
 *
 * @remarks
 * Sources are `I` (isaacus-python `12b6674`) and `O` (OneBusAway python-sdk `b90fe1f`), recorded in
 * `wiki/03-stainless-reference/python-output-observed-v1*.md`. A rule with no source is labelled
 * UNCONFIRMED where it is made.
 *
 * - Types and resource classes are PascalCase; a resource class takes the `Resource` suffix and an
 *   async twin the `Async` prefix (`EmbeddingsResource`, `AsyncEmbeddingsResource`;
 *   I resources/embeddings.py:27,120@12b6674; O resources/agency.py:23,77@b90fe1f).
 * - Members are snake_case: a camelCase wire name becomes `agency_id`
 *   (O types/agencies_with_coverage_list_response.py:19@b90fe1f). A keyword takes a trailing
 *   underscore (`from_`; O types/shared/references.py:74,138@b90fe1f). A builtin is written as it is
 *   (`list`, `id`, `type`, `input`; O types/agencies_with_coverage_list_response.py:31,
 *   O types/agency_retrieve_response.py:15, O resources/search_for_route.py:47@b90fe1f).
 */
export class PythonNamingService {
  /**
   * @param modelNamingService - the SDK model's namer, which owns casing.
   */
  constructor(private readonly modelNamingService: ModelNamingService) {}

  /**
   * Names a resource property, method, argument or client option.
   *
   * @remarks
   * The trailing underscore on a keyword argument or option, and the snake-casing of an acronym run
   * (`stopIDs`), are UNCONFIRMED: only keyword properties and plain camelCase were observed.
   *
   * @param name - a config or wire name, such as `card_id` or `agencyId`.
   * @returns the snake_case name, `class_` for `class`.
   */
  toMemberName(name: string): string {
    const memberName = toModuleName(name);
    return pythonKeywords.includes(memberName) ? `${memberName}_` : memberName;
  }

  /**
   * Names a type or class.
   *
   * @remarks
   * A name that is a keyword is not renamed: no SDK shows how Stainless renames one (UNCONFIRMED),
   * so `findNameNote` reports it instead.
   *
   * @param name - a snake_case name, such as `card_detail`.
   * @param casing - the SDK model's casing.
   * @returns the PascalCase name, `CardDetail`.
   */
  toTypeName(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toPascalCase(name, casing);
  }

  /**
   * Names a resource's sync class: its PascalCase name and `Resource`.
   *
   * @param resourceName - the resource's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns the class name, such as `CardsResource`.
   */
  toResourceClassName(resourceName: string, casing: ICasingModel): string {
    return `${this.toTypeName(resourceName, casing)}Resource`;
  }

  /**
   * Names a resource's async twin: `Async` and its sync class name.
   *
   * @param resourceName - the resource's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns the class name, such as `AsyncCardsResource`.
   */
  toAsyncResourceClassName(resourceName: string, casing: ICasingModel): string {
    return `Async${this.toResourceClassName(resourceName, casing)}`;
  }

  /**
   * Unreachable: the skeleton writes no paginated method. A Python page class is named by scheme
   * (`SyncPage`, `AsyncPage`; A pagination.py:13,50@40155da), not by item, so there is no alias to
   * name; how a page is written is M5's pagination work.
   *
   * @param itemModelName - the page's item model.
   * @throws UnwritableSdkModelException always.
   */
  toPageAliasName(itemModelName: string): never {
    throw new UnwritableSdkModelException(
      pythonTarget,
      `the page of ${itemModelName}`,
      'pagination',
    );
  }

  /**
   * Finds why a model's name cannot be a Python class: it is one of the keywords spelled like a type
   * (`False`, `None`, `True`; D46's `reservedTypeNames`).
   *
   * @remarks
   * The trigger is the catalogue's one line, "A name is not allowed in Python"; which names Stainless
   * counts beyond keywords is UNCONFIRMED.
   *
   * @param typeName - a declared model's PascalCase name.
   * @returns the Note, or `null` when the name is allowed.
   */
  findNameNote(typeName: string): IPythonNameNote | null {
    return reservedTypeNames.includes(typeName)
      ? {
          code: nameNotAllowedCode,
          description: `the model name ${typeName} is a Python keyword`,
        }
      : null;
  }
}
