import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiParameter, IOpenApiSchema } from '@stainlex/openapi';

import {
  defaultQuerySettings,
  defaultStyleByLocation,
  explodedByDefaultStyles,
  queryStyleSentByEncoding,
  scalarQueryStyleSent,
} from '../constants/query-style.constant.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { QueryEncoding } from '../enums/query-encoding.enum.js';
import type { IQueryStyleSent } from '../interfaces/i-query-style-sent.js';
import type { IResolvedSpecNode } from '../interfaces/i-resolved-spec-node.js';
import type { ISchemaFinding } from '../interfaces/i-schema-finding.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/** The schema keys that make a schema an object even when it writes no `type: object`. */
const objectSchemaKeys = ['properties', 'additionalProperties', 'allOf'] as const;

/** The code of a `style`, `explode` or `allowReserved` the SDK does not send as written. */
const styleNotHonoured = 'Parameter/StyleNotHonoured';

/**
 * Decides how each query parameter is written into the query string, and reports every `style`,
 * `explode` and `allowReserved` the SDK does not send as written (F19, D41; P1).
 *
 * @remarks
 * Whether Stainless reads `style` and `explode` is UNCONFIRMED (Q22): no source mentions them, and
 * its query encoding is described only by `query_settings`. So every query parameter resolves to
 * the encoding Stainless's defaults send, an array `comma` and an object `brackets`
 * (`metadata[key]=v`), and a declaration that says the same, or none at all, raises nothing.
 * Any other explicit `style` and `explode` raises `Parameter/StyleNotHonoured` at the key that
 * differs, saying what is sent instead. A `deepObject` without `explode` is read as `explode: true`,
 * the only form OpenAPI defines for it. `query_settings` values other than the defaults are refused
 * the same way, as `Config/NotYetHonoured` (ruling R22).
 */
export class ParameterStyleService {
  /**
   * @param schemaDiagnosticService - raises a finding once per spec pointer, however many methods
   *   share the parameter.
   * @param keyPathService - locates the `query_settings` keys in the config.
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly keyPathService: KeyPathService,
  ) {}

  /**
   * Resolves how a parameter is written into the query string, and reports the part of its
   * declaration that is not honoured.
   *
   * @param entry - the parameter, its `$ref` followed, and its pointer.
   * @param schema - the schema that types it, its `$ref`s followed, or `null` when it dangles.
   * @param location - where the parameter travels.
   * @param context - the spec and the collector.
   * @returns `comma` for an array, `brackets` for an object, and `null` for anything else, a
   *   parameter outside the query included.
   */
  resolveQueryEncoding(
    entry: IResolvedSpecNode<IOpenApiParameter>,
    schema: IOpenApiSchema | null,
    location: ParameterLocation,
    context: ISpecContext,
  ): QueryEncoding | null {
    if (location !== ParameterLocation.query) {
      this.reportNonQueryStyle(entry, location, context);
      return null;
    }
    const encoding = this.classifySchema(schema);
    this.reportAllowReserved(entry, context);
    this.reportQueryStyle(entry, encoding, context);
    return encoding;
  }

  /**
   * Refuses each `query_settings` value that is not Stainless's default: the SDK sends comma
   * separated arrays and bracketed objects only (ruling R22; non-default formats are M2).
   *
   * @param context - the build context: the validated config, its document, whose positions locate
   *   each key, and the collector, which receives one `Config/NotYetHonoured` Error per refused key.
   */
  reportRefusedQuerySettings(context: ISdkModelBuildContext): void {
    for (const [key, defaultValue] of defaultQuerySettings) {
      const value = context.config.query_settings?.[key];
      if (value === undefined || value === defaultValue) {
        continue;
      }
      context.collector.add({
        code: 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.error,
        message: `query_settings.${key}: ${value} is not honoured yet, so the SDK sends the default, ${defaultValue}.`,
        location: this.keyPathService.locateConfigKey(context.configDocument, [
          'query_settings',
          key,
        ]),
        target: null,
        fix: `Remove query_settings.${key}, or set it to ${defaultValue}.`,
      });
    }
  }

  /** Reads the encoding a schema gets: an array `comma`, an object `brackets`, else none. */
  private classifySchema(schema: IOpenApiSchema | null): QueryEncoding | null {
    if (schema?.type === 'array') {
      return QueryEncoding.comma;
    }
    const isObject =
      schema?.type === 'object' || objectSchemaKeys.some((key) => schema?.[key] !== undefined);
    return isObject ? QueryEncoding.brackets : null;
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

  /** Reports a query parameter's `style` and `explode` when they differ from what is sent. */
  private reportQueryStyle(
    entry: IResolvedSpecNode<IOpenApiParameter>,
    encoding: QueryEncoding | null,
    context: ISpecContext,
  ): void {
    const { node, specPointer } = entry;
    const sent = this.findSent(encoding);
    const keyName = this.findDifferingKey(node, sent);
    if (keyName === null) {
      return;
    }
    const name = node.name ?? '';
    const written = [
      ...(node.style === undefined ? [] : [`style: ${node.style}`]),
      ...(node.explode === undefined ? [] : [`explode: ${String(node.explode)}`]),
    ].join(', ');
    this.report(context, `${specPointer}/${keyName}`, {
      message: `The query parameter '${name}' is written ${written}, which is not honoured: ${sent.description.replace('{name}', name)}.`,
      fix: sent.fix,
    });
  }

  /** Finds what the SDK sends for an encoding, or for a value that has none. */
  private findSent(encoding: QueryEncoding | null): IQueryStyleSent {
    return (
      (encoding === null ? undefined : queryStyleSentByEncoding.get(encoding)) ??
      scalarQueryStyleSent
    );
  }

  /**
   * Finds the key of a query parameter's declaration that differs from what is sent.
   *
   * @returns `style` when the style differs; otherwise what the `explode` check finds; `null` when
   *   neither key is written or what is written says what is sent.
   */
  private findDifferingKey(
    node: IOpenApiParameter,
    sent: IQueryStyleSent,
  ): 'style' | 'explode' | null {
    if (node.style === undefined && node.explode === undefined) {
      return null;
    }
    if ((node.style ?? 'form') !== sent.style) {
      return 'style';
    }
    return this.findDifferingExplodeKey(node, sent);
  }

  /**
   * Finds the key to blame when the style matches and the effective `explode` differs: `explode`
   * when it is written, else `style`, whose OpenAPI default `explode` is what differs. A value with
   * no `explode` to send (a scalar) never differs.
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
