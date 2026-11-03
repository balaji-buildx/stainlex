import {
  type ICasingModel,
  type IMethodModel,
  type IParameterModel,
  isParameterFilledBySdk,
  ParameterLocation,
} from '@stainlex/sdk-model';

import {
  bodyArgument,
  mixedParamsArgument,
  queryArgument,
} from '../constants/params-argument-names.constant.js';
import type { IRequestEntryContext } from '../interfaces/i-request-entry-context.js';
import type { IRequestFills } from '../interfaces/i-request-fills.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** A `{name}` segment of a path template. */
const pathParameterPattern = /\{([^}]+)\}/g;

/**
 * Writes how a method's params reach the request: the options the HTTP helper is called with, the
 * statements that destructure a `params` argument, and the path (F6, F19).
 *
 * @remarks
 * A `params` argument is destructured first: path fields build the path, query fields go in `query`
 * and the rest is the `body`, as the reference SDK writes it (`const { include, ...body } = params`).
 * Two things the caller does not pass are added to the request here (F19):
 * - a required or soft-required `x-stainless-const` constant, written as its literal in the `query`,
 *   the `body` or the path it belongs to (`isParameterFilledBySdk`);
 * - the `default` of a query field marked `x-stainless-useDefault`, written as
 *   `key: <caller's value> === undefined ? <default> : <caller's value>`. Only `undefined` is
 *   omitted: an explicit `null` is sent as `null`, as the runtime encodes it. How Stainless writes a
 *   sent default is UNCONFIRMED (D38).
 */
export class RequestEntryService {
  /**
   * @param typeScriptNamingService - cases the locals and writes the property keys.
   * @param typeDeclarationService - says which parameters are params fields, and writes the literal
   *   of a filled constant.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
  ) {}

  /**
   * Writes the statements and the request options for a method's params argument.
   *
   * @param method - the method.
   * @param paramsArgument - the params argument's name, or `null` when there is none.
   * @param context - the casing, the request scope and whether the argument is required.
   * @returns the statements, then the options, in order, without `...options`.
   */
  renderRequestEntries(
    method: IMethodModel,
    paramsArgument: string | null,
    context: IRequestEntryContext,
  ): [string[], string[]] {
    const fields = this.typeDeclarationService.listParamsFields(method.parameters);
    const fills: IRequestFills = {
      query: this.renderFills(method, ParameterLocation.query, context.requestScope),
      body: this.renderFills(method, ParameterLocation.body, context.requestScope),
    };
    return paramsArgument === mixedParamsArgument
      ? this.renderMixedEntries(method, fields, fills, context)
      : [[], this.renderUnmixedEntries(paramsArgument, fields, fills)];
  }

  /**
   * Writes the path: a string literal, or a template that percent-encodes each path parameter, the
   * value the SDK fills in for a constant path parameter included.
   *
   * @param method - the method.
   * @param casing - the casing of the locals the template reads.
   * @param requestScope - a request scope, which writes the literal of a filled constant.
   * @returns the path as TypeScript.
   */
  renderPath(method: IMethodModel, casing: ICasingModel, requestScope: ITypeScope): string {
    const { path } = method;
    if (!path.includes('{')) {
      return JSON.stringify(path);
    }
    const fills = new Map(
      method.parameters
        .filter((parameter) => isParameterFilledBySdk(parameter))
        .map((parameter) => [parameter.wireName, this.renderFillValue(parameter, requestScope)]),
    );
    const template = path.replace(
      pathParameterPattern,
      (_segment, wireName: string) =>
        `\${encodeURIComponent(${fills.get(wireName) ?? this.typeScriptNamingService.toCamelCase(wireName, casing)})}`,
    );
    return `\`${template}\``;
  }

  /**
   * Writes the options when the params argument is the `query` or the `body` itself, or when there
   * is no params argument.
   */
  private renderUnmixedEntries(
    paramsArgument: string | null,
    fields: readonly IParameterModel[],
    fills: IRequestFills,
  ): string[] {
    const queryDefaults = this.renderDefaults(fields, ({ wireName }, isNarrowed) =>
      this.renderMember(queryArgument, wireName, !isNarrowed),
    );
    return [
      ...this.renderEntry(queryArgument, paramsArgument === queryArgument ? queryArgument : null, [
        ...fills.query,
        ...queryDefaults,
      ]),
      ...this.renderEntry(
        bodyArgument,
        paramsArgument === bodyArgument ? bodyArgument : null,
        fills.body,
      ),
    ];
  }

  /**
   * Writes the destructuring and the options of a `params` argument: with a body the query fields
   * are bound to locals and go in `query`, and the rest is the `body`; without one the rest is the
   * `query`.
   */
  private renderMixedEntries(
    method: IMethodModel,
    fields: readonly IParameterModel[],
    fills: IRequestFills,
    { casing, isParamsRequired }: IRequestEntryContext,
  ): [string[], string[]] {
    const pathBindings = this.renderBindings(fields, ParameterLocation.path, casing);
    const queryBindings = this.renderBindings(fields, ParameterLocation.query, casing);
    const hasBody =
      method.paramsComposedModels.length > 0 ||
      fields.some(({ location }) => location === ParameterLocation.body);
    const source = isParamsRequired ? 'params' : 'params ?? {}';
    const destructure = (names: readonly string[]): string[] => [
      `const { ${names.join(', ')} } = ${source};`,
    ];
    if (hasBody) {
      return [
        destructure([...pathBindings, ...queryBindings, '...body']),
        [
          ...this.renderEntry(queryArgument, null, [
            ...this.renderQueryEntries(fields, casing),
            ...fills.query,
          ]),
          ...this.renderEntry(bodyArgument, bodyArgument, fills.body),
        ],
      ];
    }
    const hasQuery = queryBindings.length > 0;
    const queryDefaults = this.renderDefaults(fields, ({ wireName }) =>
      this.renderMember(queryArgument, wireName, false),
    );
    return [
      destructure(hasQuery ? [...pathBindings, '...query'] : pathBindings),
      [
        ...this.renderEntry(queryArgument, hasQuery ? queryArgument : null, [
          ...fills.query,
          ...queryDefaults,
        ]),
        ...this.renderEntry(bodyArgument, null, fills.body),
      ],
    ];
  }

  /**
   * Writes one request option: the object a place's fields are in, with the entries the SDK adds.
   *
   * @param place - the option's name, `query` or `body`.
   * @param base - the expression of the object the caller's fields are in, or `null` when none is.
   * @param extras - the `key: value` entries the SDK adds.
   * @returns the option, or none when there is neither a base nor an extra.
   */
  private renderEntry(place: string, base: string | null, extras: readonly string[]): string[] {
    if (extras.length === 0) {
      return base === null ? [] : [base === place ? place : `${place}: ${base}`];
    }
    const spread = base === null ? [] : [`...${base}`];
    return [`${place}: { ${[...spread, ...extras].join(', ')} }`];
  }

  /**
   * Writes the constants the SDK fills in at one place, each as `key: 'value'`.
   */
  private renderFills(
    method: IMethodModel,
    location: ParameterLocation,
    requestScope: ITypeScope,
  ): string[] {
    return method.parameters
      .filter((parameter) => parameter.location === location && isParameterFilledBySdk(parameter))
      .map(
        (parameter) =>
          `${this.typeScriptNamingService.toPropertyKey(parameter.wireName)}: ${this.renderFillValue(parameter, requestScope)}`,
      );
  }

  /** Writes the literal an SDK-filled constant is sent as, without `| null`. */
  private renderFillValue(parameter: IParameterModel, requestScope: ITypeScope): string {
    return this.typeDeclarationService.renderType(
      { ...parameter.type, isNullable: false },
      requestScope,
    );
  }

  /**
   * Writes the defaults the SDK sends for query fields the caller left out, each as
   * `key: <value> === undefined ? <default> : <value>`.
   *
   * @param fields - the params fields.
   * @param readValue - writes the expression that reads one field's value from the caller; its
   *   second argument says the read follows the `undefined` check, so a nullable object is narrowed.
   */
  private renderDefaults(
    fields: readonly IParameterModel[],
    readValue: (parameter: IParameterModel, isNarrowed: boolean) => string,
  ): string[] {
    return fields
      .filter(
        ({ location, isDefaultSent, defaultValue }) =>
          location === ParameterLocation.query && isDefaultSent && defaultValue !== null,
      )
      .map(
        (parameter) =>
          `${this.typeScriptNamingService.toPropertyKey(parameter.wireName)}: ${readValue(parameter, false)} === undefined ? ${JSON.stringify(parameter.defaultValue)} : ${readValue(parameter, true)}`,
      );
  }

  /**
   * Writes the read of one property of an object: `query.limit`, `query?.limit` or
   * `query['page-size']`.
   */
  private renderMember(object: string, wireName: string, isNullable: boolean): string {
    const key = this.typeScriptNamingService.toPropertyKey(wireName);
    const chain = isNullable ? '?.' : '.';
    return key === wireName
      ? `${object}${chain}${key}`
      : `${object}${isNullable ? '?.' : ''}[${key}]`;
  }

  /**
   * Writes the `key: value` entries of the query fields a destructured `params` binds to locals,
   * the value being the local, or the local with its default.
   */
  private renderQueryEntries(fields: readonly IParameterModel[], casing: ICasingModel): string[] {
    return fields
      .filter(({ location }) => location === ParameterLocation.query)
      .map((parameter) => {
        const key = this.typeScriptNamingService.toPropertyKey(parameter.wireName);
        const name = this.typeScriptNamingService.toCamelCase(parameter.wireName, casing);
        const [sentDefault] = this.renderDefaults([parameter], () => name);
        return sentDefault ?? (key === name ? key : `${key}: ${name}`);
      });
  }

  /**
   * Writes the destructuring bindings of the fields that travel in one place: the property key,
   * renamed to the camelCased local the path uses when the two differ (`account_id: accountID`).
   */
  private renderBindings(
    fields: readonly IParameterModel[],
    location: ParameterLocation,
    casing: ICasingModel,
  ): string[] {
    return fields
      .filter((parameter) => parameter.location === location)
      .map(({ wireName }) => {
        const key = this.typeScriptNamingService.toPropertyKey(wireName);
        const name = this.typeScriptNamingService.toCamelCase(wireName, casing);
        return key === name ? key : `${key}: ${name}`;
      });
  }
}
