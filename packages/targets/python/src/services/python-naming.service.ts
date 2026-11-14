import type { ICasingModel, INestedTypeNameModel, ModelNamingService } from '@stainlex/sdk-model';
import {
  DiagnosticSeverity,
  type ITargetWarning,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { pythonKeywords, reservedTypeNames } from '../constants/python-keywords.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import type { IResourceClassNames } from '../interfaces/i-resource-class-names.js';
import type { IStreamingSplitNames } from '../interfaces/i-streaming-split-names.js';

/** Where a lower-case letter or digit meets a capital: a word boundary of a camelCase name. */
const wordBoundaryPattern = /([a-z0-9])([A-Z])/g;

/**
 * The characters of a wire name that cannot be part of a Python name, each written as `_`
 * (`git.commit.id.describe-short` is `git_commit_id_describe_short`,
 * O types/config_retrieve_response.py:42@b90fe1f).
 */
const nameSeparatorPattern = /[.-]/g;

/** The catalogued code of a name Python does not allow (`diagnostics-catalogue.md`, Note). */
const nameNotAllowedCode = 'Python/NameNotAllowed';

/**
 * Names everything the Python writer declares (resource classes, members, types and the modules
 * their files take), so each is spelled once, for the writer, the profile and the layout alike.
 *
 * @remarks
 * Sources are `I` (isaacus-python `12b6674`) and `O` (OneBusAway python-sdk `b90fe1f`), recorded in
 * `wiki/03-stainless-reference/python-output-observed-v1*.md`. A rule with no source is labelled
 * UNCONFIRMED where it is made.
 *
 * - Types and resource classes are PascalCase; a resource class takes the `Resource` suffix and an
 *   async twin the `Async` prefix (`EmbeddingsResource`, `AsyncEmbeddingsResource`;
 *   I resources/embeddings.py:27,120@12b6674; O resources/agency.py:23,77@b90fe1f). The suffix is
 *   per SDK: A has none (`Completions`, A resources/completions.py:28@40155da) and the config that
 *   decides it is UNCONFIRMED (F22; python-output-observed-v1-2, topic 6), so the stock I and O form
 *   is always written.
 * - A model's module is its name in snake_case, one file per model under `types/`
 *   (python-output-observed-v1.md, topic 1).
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
    const memberName = this.toSnakeCase(name).replace(nameSeparatorPattern, '_');
    return pythonKeywords.includes(memberName) ? `${memberName}_` : memberName;
  }

  /**
   * Names an inline object's class: the names from its root type down, then its own, joined
   * (`VehiclesForAgencyListResponseDataListTripStatus`,
   * O types/vehicles_for_agency_list_response.py:48@b90fe1f).
   *
   * @remarks
   * Some observed classes take the short form, the property's name alone (`Usage` in
   * I types/embedding_response.py:21@12b6674, `Agency` in O types/shared/references.py:29@b90fe1f);
   * what selects it is UNCONFIRMED, so the joined form of O's response modules is always written.
   *
   * @param nestedName - the object's nested name from the SDK model.
   * @returns the class name.
   */
  toNestedTypeName(nestedName: INestedTypeNameModel): string {
    return `${nestedName.parentNames.join('')}${nestedName.name}`;
  }

  /**
   * Names a declared model's params twin, the `TypedDict` a request sends it as: the model's name
   * and `Param` (`TextBlockParam`, A types/text_block_param.py:14@40155da).
   *
   * @param modelName - the model's PascalCase name.
   * @returns the twin's name.
   */
  toParamTypeName(modelName: string): string {
    return `${modelName}Param`;
  }

  /**
   * Names the four params types of a streaming method (A types/completion_create_params.py:26,
   * 108,116,136@40155da).
   *
   * @param baseName - the method's params type name, such as `CompletionCreateParams`.
   * @returns `<base>Base`, `<base>NonStreaming`, `<base>Streaming` and the union, `<base>`.
   */
  toStreamingSplitNames(baseName: string): IStreamingSplitNames {
    return {
      base: `${baseName}Base`,
      nonStreaming: `${baseName}NonStreaming`,
      streaming: `${baseName}Streaming`,
      union: baseName,
    };
  }

  /**
   * Names the module a model's file takes.
   *
   * @param typeName - the model's PascalCase name, such as `CardDetail`.
   * @returns the snake_case module name, such as `card_detail`.
   */
  toModuleName(typeName: string): string {
    return this.toSnakeCase(typeName);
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
   * Names a resource's sync class: its PascalCase name and `Resource` (UNCONFIRMED whether the
   * config can drop the suffix, see the class remarks).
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
   * Names the six classes of a resource's module: the sync class, its async twin, and each one's
   * `WithRawResponse` and `WithStreamingResponse` wrapper, the suffixes added to the class name
   * (`O resources/agency.py:23,77,131,140,149,158@b90fe1f`,
   * `I resources/embeddings.py:27,120@12b6674`).
   *
   * @param resourceName - the resource's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns the names, such as `CardsResource` and `AsyncCardsResourceWithRawResponse`.
   */
  toResourceClassNames(resourceName: string, casing: ICasingModel): IResourceClassNames {
    const sync = this.toResourceClassName(resourceName, casing);
    const async = this.toAsyncResourceClassName(resourceName, casing);
    return {
      sync,
      async,
      rawResponse: `${sync}WithRawResponse`,
      asyncRawResponse: `${async}WithRawResponse`,
      streamingResponse: `${sync}WithStreamingResponse`,
      asyncStreamingResponse: `${async}WithStreamingResponse`,
    };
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
   * The finding is raised as catalogued, a Note, and the model is refused beside it because its
   * renaming rule is UNCONFIRMED (`PythonUnwritableShapeFinder`, task 417).
   *
   * @param typeName - a declared model's PascalCase name.
   * @param specPointer - the JSON pointer of the model's spec node, or `null`.
   * @returns the finding, or `null` when the name is allowed.
   */
  findNameNote(typeName: string, specPointer: string | null): ITargetWarning | null {
    return reservedTypeNames.includes(typeName)
      ? {
          code: nameNotAllowedCode,
          severity: DiagnosticSeverity.note,
          specPointer,
          description: `model ${typeName}: the name is a Python keyword`,
        }
      : null;
  }

  /** Splits a camelCase or PascalCase name at its word boundaries and joins it in snake_case. */
  private toSnakeCase(name: string): string {
    return name.replace(wordBoundaryPattern, '$1_$2').toLowerCase();
  }
}
