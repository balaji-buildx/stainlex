import {
  type IJsonObject,
  isJsonArray,
  isJsonObject,
  type JsonValue,
  languageNames,
} from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiMediaType, SpecPointerService } from '@stainlex/openapi';

import type { ICodeSnippetModel } from '../interfaces/i-code-snippet-model.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMediaTypeModel } from '../interfaces/i-media-type-model.js';
import type { IMethodExampleModel } from '../interfaces/i-method-example-model.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/**
 * Reads the extensions an operation hands to the SDK model for a later feature to act on (F8, D31):
 * snippets, examples, request and success response media types, and effective security.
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
 * - `x-stainless-naming` is read on schemas only, by `SchemaExtensionService` (erratum 33-R1).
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
   * @returns the method's snippets, examples, request and success response media types, declared
   *   response statuses, and effective security alternatives.
   */
  readOperationExtensions(
    endpoint: IEndpoint,
    context: ISpecContext,
  ): Pick<
    IMethodModel,
    | 'snippets'
    | 'examples'
    | 'requestMediaTypes'
    | 'responseMediaTypes'
    | 'responseStatuses'
    | 'securityAlternatives'
  > {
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
      requestMediaTypes: this.listMediaTypes(endpoint.requestBody?.content ?? null),
      responseMediaTypes: this.listMediaTypes(endpoint.successResponse?.content ?? null),
      responseStatuses: Object.keys(operation.responses ?? {}),
      securityAlternatives: this.listSecurityAlternatives(endpoint, context),
    };
  }

  /**
   * Lists the alternatives of an operation's effective security: its own `security`, else the
   * document's, and raises `Security/SchemeNotFound` for each scheme name the spec does not define.
   *
   * @remarks
   * An undefined name stays in its alternative, which no client option can satisfy (an option that
   * names it raises the same finding), so it is never read as no authentication. The finding sits
   * at the name inside the list that holds it, so a root list that many operations inherit is
   * reported once.
   */
  private listSecurityAlternatives(endpoint: IEndpoint, context: ISpecContext): string[][] {
    const { document } = context.spec;
    const definedNames = Object.keys(document.components?.securitySchemes ?? {});
    const listSegments =
      endpoint.operation.security === undefined
        ? ['security']
        : ['paths', endpoint.path, endpoint.httpMethod, 'security'];
    const requirements = endpoint.operation.security ?? document.security ?? [];
    return requirements.map((requirement, index) =>
      Object.keys(requirement).map((name) => {
        if (!definedNames.includes(name)) {
          this.schemaDiagnosticService.report(context, {
            code: 'Security/SchemeNotFound',
            severity: DiagnosticSeverity.error,
            message: `The security requirement names ${name}, which components.securitySchemes does not define, so no client option can satisfy it.`,
            jsonPointer: this.specPointerService.format([...listSegments, String(index), name]),
            fix:
              definedNames.length === 0
                ? 'Define the scheme under components.securitySchemes in the spec.'
                : `Name one of the schemes the spec defines: ${definedNames.join(', ')}.`,
          });
        }
        return name;
      }),
    );
  }

  /** Reads a mapping of language to code: `x-stainless-snippets`, or an example's `request`. */
  private readSnippets(
    value: JsonValue | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): ICodeSnippetModel[] {
    if (value === undefined || !isJsonObject(value)) {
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
    const entries: ReadonlyArray<[JsonValue, string]> = isJsonArray(value)
      ? value.map((example, index) => [example, `${jsonPointer}/${String(index)}`])
      : [[value, jsonPointer]];
    return entries.flatMap(([example, examplePointer]) => {
      if (!isJsonObject(example)) {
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
    if (request !== undefined && !isJsonObject(request)) {
      this.reportShape(`${jsonPointer}/request`, 'a mapping of language to code', context);
    }
    return {
      title: typeof title === 'string' ? title : null,
      requests: this.readSnippets(request, `${jsonPointer}/request`, context),
      response: response ?? null,
    };
  }

  /**
   * Lists a request body's or success response's media types, each with the targets its
   * `x-stainless-only` leaves out.
   */
  private listMediaTypes(
    content: Readonly<Record<string, IOpenApiMediaType>> | null,
  ): IMediaTypeModel[] {
    return Object.entries(content ?? {}).map(([mediaType, entry]) => {
      const only = entry['x-stainless-only'];
      const languages =
        only !== undefined && isJsonArray(only)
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
}
