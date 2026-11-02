import { type IJsonObject, type JsonValue, languageNames } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiMediaType, SpecPointerService } from '@stainlex/openapi';

import { nodeTargetSynonyms } from '../constants/node-target-synonyms.constant.js';
import type { ICodeSnippetModel } from '../interfaces/i-code-snippet-model.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMediaTypeModel } from '../interfaces/i-media-type-model.js';
import type { IMethodExampleModel } from '../interfaces/i-method-example-model.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { INamingOverrideModel } from '../interfaces/i-naming-override-model.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/** A name category of `x-stainless-naming`, such as `type_name`: a snake_case word, never a number. */
const nameCategoryPattern = /^[a-z][a-z0-9_]*$/;

/**
 * Reads the extensions an operation, or a declared model's schema, hands to the SDK model for a
 * later feature to act on (F8, D31): snippets, examples, request media types and naming overrides.
 *
 * @remarks
 * - `x-stainless-snippets` maps a language to code. A key that is not a language, or a value that is
 *   not a string, is `OAS/ExtensionShapeInvalid` (Warning) and that entry is skipped; so its keys
 *   are never integer-like, and the mapping keeps the order the spec writes them (P3). Which keys
 *   Stainless accepted is UNCONFIRMED (D38): stainlex accepts the config's language names.
 * - `x-stainless-examples` is one example or a list of them, each `{title?, request?, response?}`,
 *   `request` mapping a language to code as a snippet does. An example that is not a mapping, or a
 *   misshapen part, is `OAS/ExtensionShapeInvalid` and that part is skipped.
 * - Each request body media type is listed, with the targets its `x-stainless-only` leaves out.
 *   Media type keys begin with a letter, so the content mapping keeps the spec's order.
 * - `x-stainless-naming` maps a language to a mapping of name category to name. A key that is not a
 *   language, a category that is not a snake_case name (the categories are UNCONFIRMED, D38), or a
 *   name that is not a string, is `OAS/ExtensionShapeInvalid` and skipped; so no key is
 *   integer-like and the order is the spec's (P3). `node` is read as `typescript`.
 */
export class CarriedExtensionService {
  /**
   * @param specPointerService - writes the extensions' pointers.
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   * @param targetAttributeService - reads an `x-stainless-only` list as the targets it leaves out.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly targetAttributeService: TargetAttributeService,
  ) {}

  /**
   * Reads the carried extensions of an endpoint's operation.
   *
   * @param endpoint - the endpoint a method is bound to.
   * @param context - the spec and the collector.
   * @returns the method's snippets, examples, request media types and naming overrides.
   */
  readOperationExtensions(
    endpoint: IEndpoint,
    context: ISpecContext,
  ): Pick<IMethodModel, 'snippets' | 'examples' | 'requestMediaTypes' | 'namingOverrides'> {
    const { operation } = endpoint;
    const pointerOf = (name: string): string =>
      this.specPointerService.format(['paths', endpoint.path, endpoint.httpMethod, name]);
    return {
      snippets: this.readSnippets(
        operation['x-stainless-snippets'],
        pointerOf('x-stainless-snippets'),
        context,
      ),
      examples: this.readExamples(
        operation['x-stainless-examples'],
        pointerOf('x-stainless-examples'),
        context,
      ),
      requestMediaTypes: this.listRequestMediaTypes(endpoint.requestBody?.content ?? null),
      namingOverrides: this.readNamingOverrides(
        operation['x-stainless-naming'],
        pointerOf('x-stainless-naming'),
        context,
      ),
    };
  }

  /**
   * Reads an `x-stainless-naming` value.
   *
   * @param value - the value, untrusted, if there is one.
   * @param jsonPointer - the extension's pointer, where its findings are located.
   * @param context - the spec and the collector.
   * @returns one override per language and category, in the order the spec writes them.
   */
  readNamingOverrides(
    value: JsonValue | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): INamingOverrideModel[] {
    if (value === undefined || !this.isJsonObject(value)) {
      return [];
    }
    return Object.entries(value).flatMap(([language, names]) => {
      if (!languageNames.includes(language) || !this.isJsonObject(names)) {
        this.reportShape(
          `${jsonPointer}/${language}`,
          'a mapping of name category to name, under a known language',
          context,
        );
        return [];
      }
      return Object.entries(names).flatMap(([category, name]) => {
        if (typeof name !== 'string' || !nameCategoryPattern.test(category)) {
          this.reportShape(`${jsonPointer}/${language}/${category}`, 'a string', context);
          return [];
        }
        return [{ target: nodeTargetSynonyms[language] ?? language, category, name }];
      });
    });
  }

  /** Reads a mapping of language to code: `x-stainless-snippets`, or an example's `request`. */
  private readSnippets(
    value: JsonValue | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): ICodeSnippetModel[] {
    if (value === undefined || !this.isJsonObject(value)) {
      return [];
    }
    return Object.entries(value).flatMap(([target, code]) => {
      if (!languageNames.includes(target) || typeof code !== 'string') {
        this.reportShape(`${jsonPointer}/${target}`, 'code written for a known language', context);
        return [];
      }
      return [{ target, code }];
    });
  }

  /** Reads `x-stainless-examples`: one example, or a list of them. */
  private readExamples(
    value: JsonValue | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): IMethodExampleModel[] {
    if (value === undefined || value === null || typeof value !== 'object') {
      return [];
    }
    const entries: ReadonlyArray<[JsonValue, string]> = this.isJsonArray(value)
      ? value.map((example, index) => [example, `${jsonPointer}/${String(index)}`])
      : [[value, jsonPointer]];
    return entries.flatMap(([example, examplePointer]) => {
      if (!this.isJsonObject(example)) {
        this.reportShape(examplePointer, 'a mapping of title, request and response', context);
        return [];
      }
      return [this.toExample(example, examplePointer, context)];
    });
  }

  /** Reads one example mapping. */
  private toExample(
    example: IJsonObject,
    jsonPointer: string,
    context: ISpecContext,
  ): IMethodExampleModel {
    const { title, request, response } = example;
    if (title !== undefined && typeof title !== 'string') {
      this.reportShape(`${jsonPointer}/title`, 'a string', context);
    }
    if (request !== undefined && !this.isJsonObject(request)) {
      this.reportShape(`${jsonPointer}/request`, 'a mapping of language to code', context);
    }
    return {
      title: typeof title === 'string' ? title : null,
      requests: this.readSnippets(request, `${jsonPointer}/request`, context),
      response: response ?? null,
    };
  }

  /** Lists a request body's media types, each with the targets its `x-stainless-only` leaves out. */
  private listRequestMediaTypes(
    content: Readonly<Record<string, IOpenApiMediaType>> | null,
  ): IMediaTypeModel[] {
    return Object.entries(content ?? {}).map(([mediaType, entry]) => {
      const only = entry['x-stainless-only'];
      const languages =
        only !== undefined && this.isJsonArray(only)
          ? only.flatMap((language) => (typeof language === 'string' ? [language] : []))
          : undefined;
      return { mediaType, excludedTargets: this.targetAttributeService.readOnly(languages) };
    });
  }

  /** Reports a misshapen part of a carried extension, which is skipped. */
  private reportShape(jsonPointer: string, expected: string, context: ISpecContext): void {
    this.schemaDiagnosticService.report(context, {
      code: 'OAS/ExtensionShapeInvalid',
      severity: DiagnosticSeverity.warning,
      message: `This extension value must be ${expected}, so it is ignored.`,
      jsonPointer,
      fix: null,
    });
  }

  private isJsonObject(value: JsonValue): value is IJsonObject {
    return typeof value === 'object' && value !== null && !this.isJsonArray(value);
  }

  private isJsonArray(value: JsonValue): value is readonly JsonValue[] {
    return Array.isArray(value);
  }
}
