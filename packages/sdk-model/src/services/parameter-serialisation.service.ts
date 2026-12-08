import type { IStainlessConfig } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiParameter, IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import {
  arrayStyleSentByFormat,
  defaultStyleByLocation,
  explodedByDefaultStyles,
  objectStyleSentByFormat,
  scalarStyleSent,
} from '../constants/query-style.constant.js';
import { targetQueryDefaults } from '../constants/target-query-defaults.constant.js';
import { ArrayFormat } from '../enums/array-format.enum.js';
import { NestedFormat } from '../enums/nested-format.enum.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { QueryValueShape } from '../enums/query-value-shape.enum.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { IQuerySettingsModel } from '../interfaces/i-query-settings-model.js';
import type { ITargetQueryDefaultModel } from '../interfaces/i-target-query-default-model.js';
import type { IQueryStyleSent } from '../interfaces/i-query-style-sent.js';
import type { IResolvedSpecNode } from '../interfaces/i-resolved-spec-node.js';
import type { ISchemaFinding } from '../interfaces/i-schema-finding.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The schema keys that make a schema an object even when it writes no `type: object`. */
const objectSchemaKeys = ['properties', 'additionalProperties', 'allOf'] as const;

/** How many unions nested in unions are read, which keeps a recursive union from looping. */
const maxUnionDepth = 8;

/** The code of a `style`, `explode` or `allowReserved` the SDK does not send as written. */
const styleNotHonoured = 'Parameter/StyleNotHonoured';

/** The suffix a bracket-named query parameter ends in (`ids[]`, F19 contract 3). */
const bracketSuffix = '[]';

/**
 * Resolves `query_settings`, reports every parameter `style`, `explode` and `allowReserved` the SDK
 * does not send as written, and names bracket-named query parameters (F19, D41; P1).
 *
 * @remarks
 * Whether Stainless reads `style` and `explode` is UNCONFIRMED (Q22): no source mentions them, and
 * its query encoding is described only by `query_settings`. So a query value is sent as the
 * configured format sends it (an array comma separated and an object as `metadata[key]=v` by
 * default), and a declaration that says the same, or none at all, raises nothing. The `indices` and
 * `brackets` array formats and the `dots` nested format have no OpenAPI style, so any written
 * `style` or `explode` on such a value differs. Any other explicit `style` and
 * `explode` raises `Parameter/StyleNotHonoured` at the key that differs, saying what is sent instead.
 * A union is read by the shapes of its variants (`null` ones dropped): one shape reads as that
 * shape, and a mix agrees with a declaration that matches any of its shapes. A `deepObject` with no
 * `explode` is read as exploded, which is stainlex's leniency (UNCONFIRMED, D38). A parameter
 * written with `content` takes no `style`, so nothing is reported here: the TypeScript writer
 * refuses it. Every `query_settings` value is honoured (F19 contracts 1 and 2), which supersedes
 * ruling R22's refusal of the non-default values.
 */
export class ParameterSerialisationService {
  /**
   * @param schemaDiagnosticService - raises a finding once per spec pointer, however many methods
   *   share the parameter.
   * @param typeReferenceService - follows the `$ref`s of a union's variants.
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly typeReferenceService: TypeReferenceService,
  ) {}

  /**
   * Resolves `query_settings` with Stainless's defaults, `comma` and `brackets`, filled in
   * (CR:114-115). Every value is honoured (F19 contracts 1 and 2).
   *
   * @param config - the validated config.
   * @param defaults - the per-target defaults, `targetQueryDefaults` unless a spec supplies its own.
   * @returns the query formats the SDK sends, with the per-target defaults the config does not
   *   override: a format the config sets applies to every target, so it drops that target default.
   */
  resolveQuerySettings(
    config: IStainlessConfig,
    defaults: readonly ITargetQueryDefaultModel[] = targetQueryDefaults,
  ): IQuerySettingsModel {
    const { array_format: arrayFormat, nested_format: nestedFormat } = config.query_settings ?? {};
    return {
      arrayFormat: arrayFormat === undefined ? ArrayFormat.comma : ArrayFormat[arrayFormat],
      nestedFormat: nestedFormat === undefined ? NestedFormat.brackets : NestedFormat[nestedFormat],
      targetDefaults: defaults.flatMap(({ target, ...formats }) => {
        const unset: ITargetQueryDefaultModel = {
          target,
          ...(arrayFormat === undefined ? { arrayFormat: formats.arrayFormat } : {}),
          ...(nestedFormat === undefined ? { nestedFormat: formats.nestedFormat } : {}),
        };
        return unset.arrayFormat === undefined && unset.nestedFormat === undefined ? [] : [unset];
      }),
    };
  }

  /**
   * Reports the part of a parameter's serialisation declaration that is not honoured.
   *
   * @param entry - the parameter, its `$ref` followed, and its pointer.
   * @param schema - the schema that types it, its `$ref`s followed, or `null` when it dangles.
   * @param location - where the parameter travels.
   * @param context - the spec, the collector and the query formats sent.
   */
  reportStyle(
    entry: IResolvedSpecNode<IOpenApiParameter>,
    schema: IOpenApiSchema | null,
    location: ParameterLocation,
    context: ISdkModelBuildContext,
  ): void {
    if (entry.node.content !== undefined && entry.node.schema === undefined) {
      return;
    }
    if (location !== ParameterLocation.query) {
      this.reportNonQueryStyle(entry, location, context);
      return;
    }
    this.reportAllowReserved(entry, context);
    this.reportQueryStyle(entry, this.classifyShapes(schema, context, 0), context);
  }

  /**
   * Maps one method's bracket-named query parameters (`ids[]`, F19 contract 3) to names without the
   * trailing `[]`. The SDK name loses it under every format. Under the `brackets` array format the
   * wire name loses it only when the value is always an array, because the runtime adds `[]` back to
   * arrays alone (ruling OD-18): arrayness is read from the resolved schema, so a `$ref` to an array
   * component counts, and a union counts only when every non-null variant is an array. Any other
   * bracket-named parameter keeps its wire name exactly as the spec writes it.
   *
   * - Under `brackets`: `Parameter/NameHasBrackets` (Note). An array query parameter without `[]`
   *   beside an array one with it is `Parameter/MissingBrackets` (Error).
   * - Under any other format: `Parameter/BracketsFormatNotSet` (Warning).
   *
   * @remarks
   * When Stainless raises each code is UNCONFIRMED: S9 names the codes only (D38). A string
   * `x-stainless-param` still names the SDK field. A bare `ids` beside `ids[]` under `brackets`
   * gives two parameters named `ids`, which the TypeScript writer refuses (`duplicateParamsField`;
   * UNCONFIRMED corner).
   *
   * @param parameters - one method's parameters, after positional names are matched against the
   *   spec's wire names.
   * @param specParameters - the endpoint's spec parameters, whose schemas say which values are arrays.
   * @param context - the spec, the collector and the query formats sent.
   * @returns the parameters, bracket-named ones renamed; a new list, the input untouched.
   */
  mapToBracketFreeParameters(
    parameters: readonly IParameterModel[],
    specParameters: ReadonlyArray<IResolvedSpecNode<IOpenApiParameter>>,
    context: ISdkModelBuildContext,
  ): IParameterModel[] {
    const isBracketsFormat = context.querySettings.arrayFormat === ArrayFormat.brackets;
    const arrayPointers = new Set(
      specParameters
        .filter(({ node }) => this.isArrayValued(node, context))
        .map(({ specPointer }) => specPointer),
    );
    const bracketed = parameters.filter((parameter) => this.isBracketNamed(parameter));
    const named = parameters.map((parameter) => {
      if (!bracketed.includes(parameter)) {
        return parameter;
      }
      const isSentWithBrackets = isBracketsFormat && arrayPointers.has(parameter.specPointer);
      this.reportBracketName(parameter, isBracketsFormat, isSentWithBrackets, context);
      const bareName = parameter.wireName.slice(0, -bracketSuffix.length);
      return {
        ...parameter,
        name: parameter.name === parameter.wireName ? bareName : parameter.name,
        wireName: isSentWithBrackets ? bareName : parameter.wireName,
      };
    });
    const firstArray = bracketed.find(({ specPointer }) => arrayPointers.has(specPointer));
    if (isBracketsFormat && firstArray !== undefined) {
      this.reportMissingBrackets(parameters, firstArray.wireName, arrayPointers, context);
    }
    return named;
  }

  /**
   * Lists the shapes a schema's value can take, once each, in the order they are met: a union's
   * variants one by one (`null` ones dropped), anything else as itself.
   */
  private classifyShapes(
    schema: IOpenApiSchema | null,
    context: ISpecContext,
    depth: number,
  ): QueryValueShape[] {
    const variants = schema?.oneOf ?? schema?.anyOf;
    if (variants === undefined || depth >= maxUnionDepth) {
      return [this.classifyMember(schema)];
    }
    const shapes = variants.flatMap((variant) => this.classifyVariant(variant, context, depth));
    return shapes.length === 0 ? [QueryValueShape.scalar] : [...new Set(shapes)];
  }

  /** Lists the shapes of one union variant: none for `null`, scalar for a `true` or `false`. */
  private classifyVariant(
    variant: OpenApiSchemaNode,
    context: ISpecContext,
    depth: number,
  ): QueryValueShape[] {
    if (typeof variant === 'boolean') {
      return [QueryValueShape.scalar];
    }
    const resolved = this.typeReferenceService.findSchema(variant, context);
    return resolved?.type === 'null' ? [] : this.classifyShapes(resolved, context, depth + 1);
  }

  /** Reads the shape of a schema that is not a union: an array, an object, else a scalar. */
  private classifyMember(schema: IOpenApiSchema | null): QueryValueShape {
    if (schema?.type === 'array') {
      return QueryValueShape.array;
    }
    const isObject =
      schema?.type === 'object' || objectSchemaKeys.some((key) => schema?.[key] !== undefined);
    return isObject ? QueryValueShape.object : QueryValueShape.scalar;
  }

  /** Reports a query parameter's `allowReserved: true`, which the SDK does not send. */
  private reportAllowReserved(
    entry: IResolvedSpecNode<IOpenApiParameter>,
    context: ISpecContext,
  ): void {
    const { node, specPointer } = entry;
    if (node.allowReserved !== true) {
      return;
    }
    this.report(context, `${specPointer}/allowReserved`, {
      message: `The query parameter '${node.name ?? ''}' is written allowReserved: true, which is not honoured: reserved characters in its value are percent-encoded.`,
      fix: 'Remove allowReserved.',
    });
  }

  /**
   * Reports a query parameter's `style` and `explode` when they differ from what is sent for every
   * shape its value can take.
   */
  private reportQueryStyle(
    entry: IResolvedSpecNode<IOpenApiParameter>,
    shapes: readonly QueryValueShape[],
    context: ISdkModelBuildContext,
  ): void {
    const { node, specPointer } = entry;
    const sentForShapes = shapes.map((shape) => this.findStyleSent(shape, context.querySettings));
    const keyNames = sentForShapes.map((sent) => this.findDifferingKey(node, sent));
    const [keyName] = keyNames;
    if (keyName === undefined || keyNames.includes(null)) {
      return;
    }
    const name = node.name ?? '';
    const written = [
      ...(node.style === undefined ? [] : [`style: ${node.style}`]),
      ...(node.explode === undefined ? [] : [`explode: ${String(node.explode)}`]),
    ].join(', ');
    const sent = sentForShapes.map(({ description }) => description.replaceAll('{name}', name));
    this.report(context, `${specPointer}/${keyName}`, {
      message: `The query parameter '${name}' is written ${written}, which is not honoured: ${sent.join(' or ')}.`,
      fix: sentForShapes.map(({ fix }) => fix).join(' '),
    });
  }

  /**
   * Finds the key of a query parameter's declaration that differs from what is sent.
   *
   * @returns `style` when the style differs, or is written where no style says what is sent;
   *   otherwise what the `explode` check finds; `null` when neither key is written or what is
   *   written says what is sent.
   */
  private findDifferingKey(
    node: IOpenApiParameter,
    sent: IQueryStyleSent,
  ): 'style' | 'explode' | null {
    if (node.style === undefined && node.explode === undefined) {
      return null;
    }
    if (sent.style === null) {
      return node.style === undefined ? 'explode' : 'style';
    }
    if ((node.style ?? 'form') !== sent.style) {
      return 'style';
    }
    return this.findDifferingExplodeKey(node, sent);
  }

  /**
   * Finds the key to blame when the style matches and the effective `explode` differs: `explode`
   * when it is written, else `style`, whose default `explode` is what differs. A value with no
   * `explode` to send (a scalar) never differs.
   */
  private findDifferingExplodeKey(
    node: IOpenApiParameter,
    sent: IQueryStyleSent,
  ): 'style' | 'explode' | null {
    const explode = node.explode ?? explodedByDefaultStyles.has(node.style ?? 'form');
    if (sent.explode === null || explode === sent.explode) {
      return null;
    }
    return node.explode === undefined ? 'style' : 'explode';
  }

  /**
   * Reports a path, header or cookie parameter's `style` when it is not OpenAPI's default for its
   * location, because the SDK sends the default.
   */
  private reportNonQueryStyle(
    entry: IResolvedSpecNode<IOpenApiParameter>,
    location: ParameterLocation,
    context: ISpecContext,
  ): void {
    const { node, specPointer } = entry;
    const defaultStyle = defaultStyleByLocation.get(location);
    if (node.style === undefined || node.style === defaultStyle) {
      return;
    }
    this.report(context, `${specPointer}/style`, {
      message: `The ${location} parameter '${node.name ?? ''}' is written style: ${node.style}, which is not honoured: it is sent as style: ${defaultStyle ?? ''}, OpenAPI's default for a ${location} parameter.`,
      fix: `Use style: ${defaultStyle ?? ''}, or leave style out.`,
    });
  }

  /** Finds what the SDK sends for one shape of query value under the configured formats. */
  private findStyleSent(
    shape: QueryValueShape,
    querySettings: IQuerySettingsModel,
  ): IQueryStyleSent {
    if (shape === QueryValueShape.array) {
      return arrayStyleSentByFormat.get(querySettings.arrayFormat) ?? scalarStyleSent;
    }
    return shape === QueryValueShape.object
      ? (objectStyleSentByFormat.get(querySettings.nestedFormat) ?? scalarStyleSent)
      : scalarStyleSent;
  }

  /**
   * Whether a spec parameter's value is always an array: every shape of its resolved schema (a
   * union's non-null variants one by one) is an array. One written with `content` is not.
   */
  private isArrayValued(node: IOpenApiParameter, context: ISpecContext): boolean {
    if (node.schema === undefined) {
      return false;
    }
    const shapes = this.classifyShapes(
      this.typeReferenceService.findSchema(node.schema, context),
      context,
      0,
    );
    return shapes.every((shape) => shape === QueryValueShape.array);
  }

  /** Whether a parameter is a query parameter whose wire name ends in `[]`. */
  private isBracketNamed(parameter: IParameterModel): boolean {
    return (
      parameter.location === ParameterLocation.query && parameter.wireName.endsWith(bracketSuffix)
    );
  }

  /**
   * Raises `Parameter/NameHasBrackets` (Note) under the `brackets` array format, else
   * `Parameter/BracketsFormatNotSet` (Warning), at a bracket-named parameter's name.
   *
   * @param parameter - the bracket-named parameter, as the spec names it.
   * @param isBracketsFormat - whether `array_format` is `brackets`.
   * @param isSentWithBrackets - whether the runtime adds the `[]` back: the format is `brackets` and
   *   the value is always an array.
   * @param context - the collector and the query formats sent.
   */
  private reportBracketName(
    parameter: IParameterModel,
    isBracketsFormat: boolean,
    isSentWithBrackets: boolean,
    context: ISdkModelBuildContext,
  ): void {
    const { wireName, specPointer } = parameter;
    const bareName = wireName.slice(0, -bracketSuffix.length);
    const jsonPointer = `${specPointer}/name`;
    if (isBracketsFormat) {
      const sent = isSentWithBrackets
        ? `which the brackets array format adds: the SDK names it '${bareName}' and sends ${bareName}[]=a&${bareName}[]=b`
        : `and its value is not always an array, which alone the brackets array format adds [] to: the SDK names it '${bareName}' and sends it as '${wireName}', as written`;
      this.schemaDiagnosticService.report(context, {
        code: 'Parameter/NameHasBrackets',
        severity: DiagnosticSeverity.note,
        message: `The query parameter '${wireName}' ends in [], ${sent}.`,
        jsonPointer,
        fix: `Name the parameter '${bareName}'.`,
      });
      return;
    }
    this.schemaDiagnosticService.report(context, {
      code: 'Parameter/BracketsFormatNotSet',
      severity: DiagnosticSeverity.warning,
      message: `The query parameter '${wireName}' ends in [], but query_settings.array_format is ${context.querySettings.arrayFormat}, not brackets: the SDK names it '${bareName}' and sends it as '${wireName}', as written.`,
      jsonPointer,
      fix: `Set query_settings.array_format: brackets, or name the parameter '${bareName}'.`,
    });
  }

  /**
   * Raises `Parameter/MissingBrackets` (Error) at each array query parameter of a method without
   * `[]` in its name, when an array one beside it has it.
   *
   * @param parameters - the method's parameters, as the spec names them.
   * @param bracketedName - the first bracket-named array parameter's wire name, for the message.
   * @param arrayPointers - the spec pointers of the parameters whose value is always an array.
   * @param context - the collector.
   */
  private reportMissingBrackets(
    parameters: readonly IParameterModel[],
    bracketedName: string,
    arrayPointers: ReadonlySet<string>,
    context: ISdkModelBuildContext,
  ): void {
    for (const { wireName, specPointer, location } of parameters) {
      const isBareArray =
        location === ParameterLocation.query &&
        arrayPointers.has(specPointer) &&
        !wireName.endsWith(bracketSuffix);
      if (!isBareArray) {
        continue;
      }
      this.schemaDiagnosticService.report(context, {
        code: 'Parameter/MissingBrackets',
        severity: DiagnosticSeverity.error,
        message: `The array query parameter '${wireName}' has no [] in its name, but '${bracketedName}' beside it does: under the brackets array format both are sent with [] (${wireName}[]=a).`,
        jsonPointer: `${specPointer}/name`,
        fix: `Name the parameter '${wireName}[]', as '${bracketedName}' is.`,
      });
    }
  }

  /** Raises one `Parameter/StyleNotHonoured` Warning at a pointer, once per build. */
  private report(
    context: ISpecContext,
    jsonPointer: string,
    text: Pick<ISchemaFinding, 'message' | 'fix'>,
  ): void {
    this.schemaDiagnosticService.report(context, {
      code: styleNotHonoured,
      severity: DiagnosticSeverity.warning,
      message: text.message,
      jsonPointer,
      fix: text.fix,
    });
  }
}
