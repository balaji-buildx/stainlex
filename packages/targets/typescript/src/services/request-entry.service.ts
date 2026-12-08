import {
  type ICasingModel,
  type IMethodModel,
  type IParameterModel,
  isHeaderSentByMethod,
  isParameterFilledBySdk,
  isParamsField,
  isPositionalArgument,
  ParameterLocation,
  PrimitiveKind,
  RequestEncoding,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import {
  bodyArgument,
  mixedParamsArgument,
  queryArgument,
} from '../constants/params-argument-names.constant.js';
import {
  findSentWholeBody,
  isJsonContentQuery,
  listBoundFields,
  listParamsLocations,
  renderPlaceEntry,
  renderPlaceValue,
} from '../constants/params-argument.constant.js';
import type { IRequestEntries } from '../interfaces/i-request-entries.js';
import type { IRequestEntryContext } from '../interfaces/i-request-entry-context.js';
import type { IRequestFills } from '../interfaces/i-request-fills.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { OptionTransportService } from './option-transport.service.js';
import type { ParameterBindingService } from './parameter-binding.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** A `{name}` segment of a path template. */
const pathParameterPattern = /\{([^}]+)\}/g;

/**
 * Writes how a method's params reach the request: the options the HTTP helper is called with, the
 * statements that destructure a `params` argument, the header entries and the path (F6, F19).
 *
 * @remarks
 * A `params` argument is destructured first: path fields build the path, query fields go in `query`
 * and the rest is the `body`, as the reference SDK writes it (`const { include, ...body } = params`).
 * Three things the params argument does not hold are added to the request here (F6, F19):
 * - a positional query or body argument, as `key: local` beside the params argument's fields
 *   (`query: { ...query, cursor }`), and a body sent whole as the `body` itself (`body: items`),
 *   positional or bound from its params field beside a path field, as Cloudflare's SDK writes it
 *   (`const { account_id, body } = params`, CF-M2c 1). The positional forms are UNCONFIRMED (D38);
 * - a required or soft-required `x-stainless-const` constant, written as its literal in the `query`,
 *   the `body` or the path it belongs to (`isParameterFilledBySdk`);
 * - the `default` of a query field marked `x-stainless-useDefault`, written as
 *   `key: <caller's value> === undefined ? <default> : <caller's value>`. Only `undefined` is
 *   omitted: an explicit `null` is sent as `null`, as the runtime encodes it. How Stainless writes a
 *   sent default is UNCONFIRMED (D38);
 * - a query parameter written with `content: application/json`, read as a local and sent as
 *   `filter: filter === undefined ? undefined : JSON.stringify(filter)`, OpenAPI's meaning of
 *   `content` (ruling M2-Q46, D79; the form is UNCONFIRMED).
 *
 * A header parameter is destructured into its local like a path field and sent through
 * `buildHeaders`, as the reference SDK writes it (AN, `typescript-output-observed.md`):
 * `...(x?.toString() != null ? { 'wire-name': x?.toString() } : undefined)`. A required header uses
 * the same form (UNCONFIRMED), a constant the SDK fills in is its literal, and an array is sent
 * comma-joined by `toString()`. A header that `positional_params` names is a local sent the same
 * way (UNCONFIRMED, D38).
 *
 * The options the client sends with every request join it here (F10 contract 6, ruling N6,
 * UNCONFIRMED): one sent as a body property is the first entry of every JSON-object body, so the
 * call's own value wins, and one that fills a path parameter is that parameter's value when the call
 * leaves it out. A positional argument is assigned it (`accountID ??= this._client.accountID ??
 * undefined`), a destructured field defaults to it, and with neither the method throws
 * `<Client>Error` before anything is sent.
 *
 * Every local, and every params field's key, is named like `IParameterModel.name`; every key sent is
 * its wire name. A renamed field is destructured into its local and sent as `wire: local`
 * (erratum 40-R1), as the reference SDK destructures `betas` (`const { betas, ...query } = params`).
 */
export class RequestEntryService {
  /**
   * @param typeScriptNamingService - cases the locals and writes the property keys.
   * @param typeDeclarationService - says which parameters are params fields, and writes the literal
   *   of a filled constant.
   * @param optionTransportService - writes the options sent as body properties and the path
   *   parameters they fill.
   * @param parameterBindingService - names the locals and writes the bindings that declare them.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly optionTransportService: OptionTransportService,
    private readonly parameterBindingService: ParameterBindingService,
  ) {}

  /**
   * Writes the statements and the request options for a method's params argument.
   *
   * @param method - the method.
   * @param paramsArgument - the params argument's name, or `null` when there is none.
   * @param context - the casing, the request scope, whether the argument is required, and the
   *   client whose options the request falls back to.
   * @returns the statements, then the options and the header entries, in order, without
   *   `...options`.
   */
  renderRequestEntries(
    method: IMethodModel,
    paramsArgument: string | null,
    context: IRequestEntryContext,
  ): [string[], IRequestEntries] {
    const fields = method.parameters.filter(isParamsField);
    const { casing, requestScope } = context;
    const wholeBody = findSentWholeBody(method);
    const positional = method.parameters.filter(
      (parameter) => isPositionalArgument(parameter) && parameter !== wholeBody,
    );
    const placedAt = (location: ParameterLocation): IParameterModel[] =>
      positional.filter((parameter) => parameter.location === location);
    const fills: IRequestFills = {
      query: [
        ...this.renderFills(method, ParameterLocation.query, requestScope),
        ...this.renderLocalEntries(placedAt(ParameterLocation.query), casing),
      ],
      body: [
        ...this.renderFills(method, ParameterLocation.body, requestScope),
        ...this.renderLocalEntries(placedAt(ParameterLocation.body), casing),
      ],
      bodyDefaults: this.optionTransportService.listBodyDefaults(context),
      wholeBodyLocal:
        wholeBody === undefined ? null : this.parameterBindingService.toLocal(wholeBody, casing),
      isFormBody: method.requestEncoding === RequestEncoding.formUrlEncoded,
      isParamsNullable: !context.isParamsRequired,
    };
    const [statements, options] =
      paramsArgument === mixedParamsArgument
        ? this.renderMixedEntries(method, fields, fills, context)
        : [[], this.renderUnmixedEntries(paramsArgument, fields, fills)];
    return [
      [
        ...this.optionTransportService.renderPathFallbacks(positional, context),
        ...statements,
        ...this.optionTransportService.renderPathChecks(method.parameters, context),
      ],
      { options, headers: this.renderHeaderEntries(method, context) },
    ];
  }

  /**
   * Writes the path: a string literal, or a template that percent-encodes each path parameter, the
   * value the SDK fills in for a constant path parameter included. A path parameter whose schema has
   * no type is `unknown`, which `encodeURIComponent` does not take, so it is encoded as its text,
   * `String(value)` (UNCONFIRMED: no Stainless source says how an untyped path parameter is written).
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
    const values = new Map(
      method.parameters
        .filter(({ location }) => location === ParameterLocation.path)
        .map((parameter) => [
          parameter.wireName,
          this.renderPathValue(parameter, casing, requestScope),
        ]),
    );
    const template = path.replace(
      pathParameterPattern,
      (_segment, wireName: string) =>
        `\${encodeURIComponent(${values.get(wireName) ?? this.typeScriptNamingService.toParameterName(wireName, casing)})}`,
    );
    return `\`${template}\``;
  }

  /**
   * Writes the entries of the headers object, one per header parameter the method sends
   * (`isHeaderSentByMethod`) in SDK model order: a constant the SDK fills in as
   * `'wire-name': 'value'`, any other as the spread of its local through `toString()`, which sends
   * nothing for an absent value. A header the client sends on every request has no entry (OD-59).
   */
  private renderHeaderEntries(method: IMethodModel, context: IRequestEntryContext): string[] {
    const { casing, requestScope } = context;
    return method.parameters.filter(isHeaderSentByMethod).map((parameter) => {
      const key = this.typeScriptNamingService.toPropertyKey(parameter.wireName);
      if (isParameterFilledBySdk(parameter)) {
        return `${key}: ${this.renderFillValue(parameter, requestScope)}`;
      }
      const value = `${this.parameterBindingService.toLocal(parameter, casing)}?.toString()`;
      return `...(${value} != null ? { ${key}: ${value} } : undefined)`;
    });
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
    const queryDefaults = this.renderDefaults(fields, ({ name }, isNarrowed) =>
      this.renderMember(queryArgument, name, !isNarrowed),
    );
    return [
      ...renderPlaceEntry(queryArgument, paramsArgument === queryArgument ? queryArgument : null, [
        ...fills.query,
        ...queryDefaults,
      ]),
      ...this.renderBodyEntry(
        paramsArgument === bodyArgument ? bodyArgument : fills.wholeBodyLocal,
        fills,
        paramsArgument === bodyArgument && fills.isParamsNullable,
      ),
    ];
  }

  /**
   * Writes the destructuring and the options of a `params` argument. The fields bound to locals
   * are `listBoundFields`, the rule the local-name refusal reads: with a body the query fields are
   * bound and go in `query`, and the rest is the `body`, unless a params field holds the body sent
   * whole (CF-M2c 1): its local is the `body`; without one the renamed query fields are
   * bound and the rest is the `query`. A renamed body field, `body_devices` beside a query
   * `devices` (TS-3), is bound too and sent as `devices: bodyDevices` in the `body`.
   */
  private renderMixedEntries(
    method: IMethodModel,
    fields: readonly IParameterModel[],
    fills: IRequestFills,
    context: IRequestEntryContext,
  ): [string[], string[]] {
    const { casing, isParamsRequired } = context;
    const boundFields = listBoundFields(method);
    const bind = (location: ParameterLocation): string[] =>
      this.parameterBindingService.renderBindings(boundFields, location, casing);
    const leadingBindings = [
      ...this.parameterBindingService.renderPathBindings(boundFields, context),
      ...bind(ParameterLocation.query),
      ...bind(ParameterLocation.header),
    ];
    const queryFields = fields.filter(({ location }) => location === ParameterLocation.query);
    const boundQueryFields = queryFields.filter((field) => boundFields.includes(field));
    const hasBody = listParamsLocations(method.parameters, method.paramsComposedModels).includes(
      ParameterLocation.body,
    );
    const source = isParamsRequired ? 'params' : 'params ?? {}';
    const destructure = (names: readonly string[]): string[] => [
      `const { ${names.join(', ')} } = ${source};`,
    ];
    if (hasBody) {
      const [bodyBindings, options] = this.renderBodyEntries(
        boundFields,
        boundQueryFields,
        fills,
        casing,
      );
      return [destructure([...leadingBindings, ...bodyBindings]), options];
    }
    const hasQuery = queryFields.length > 0;
    const queryDefaults = this.renderDefaults(
      queryFields.filter((field) => !boundQueryFields.includes(field)),
      ({ name }) => this.renderMember(queryArgument, name, false),
    );
    return [
      destructure(hasQuery ? [...leadingBindings, '...query'] : leadingBindings),
      [
        ...renderPlaceEntry(queryArgument, hasQuery ? queryArgument : null, [
          ...fills.query,
          ...queryDefaults,
          ...this.renderLocalEntries(boundQueryFields, casing),
        ]),
        ...this.renderBodyEntry(fills.wholeBodyLocal, fills, false),
      ],
    ];
  }

  /**
   * Writes the body bindings and the options of a `params` argument that has a body: the bound
   * query fields go in `query`, a renamed body field is bound and added to the `body` under its wire
   * name, and the rest is the `body` (`...body`), unless a params field holds the body sent whole.
   *
   * @param boundFields - `listBoundFields`.
   * @param boundQueryFields - the bound query fields.
   * @param fills - the entries the SDK adds, and the local of a body sent whole.
   * @param casing - the SDK model's casing.
   * @returns the bindings that follow the path, query and header ones, then the options.
   */
  private renderBodyEntries(
    boundFields: readonly IParameterModel[],
    boundQueryFields: readonly IParameterModel[],
    fills: IRequestFills,
    casing: ICasingModel,
  ): [string[], string[]] {
    const isBodySentWhole = fills.wholeBodyLocal !== null;
    const boundBodyFields = boundFields.filter(
      ({ location }) => location === ParameterLocation.body,
    );
    const renamedBody = isBodySentWhole ? [] : this.renderLocalEntries(boundBodyFields, casing);
    return [
      [
        ...this.parameterBindingService.renderBindings(
          boundBodyFields,
          ParameterLocation.body,
          casing,
        ),
        ...(isBodySentWhole ? [] : ['...body']),
      ],
      [
        ...renderPlaceEntry(queryArgument, null, [
          ...this.renderLocalEntries(boundQueryFields, casing),
          ...fills.query,
        ]),
        ...this.renderBodyEntry(
          fills.wholeBodyLocal ?? bodyArgument,
          { ...fills, body: [...fills.body, ...renamedBody] },
          false,
        ),
      ],
    ];
  }

  /**
   * Writes the `body` option. An object body (JSON, form-urlencoded or multipart) starts with the
   * options sent as body properties (`OptionTransportService.renderDefaultedBody`); a body sent whole
   * is sent as the caller gave it.
   *
   * A form-urlencoded body is sent as the string the runtime's `stringifyQuery` builds with the
   * SDK's query format, the query rules F15 names for a form (M2a X3 passthrough; how Stainless
   * encodes a form is UNCONFIRMED). The string goes on the wire as it is, because the call sets a
   * `Content-Type`, so a space is `%20`, as the reference SDK sends its `stringifyQuery` string
   * (AN-M2b 8). A params argument the caller may leave `null` is read as `body ?? {}`.
   *
   * @param base - the expression of the object the caller's fields are in, or `null` when none is.
   * @param fills - the entries the SDK adds, the local of a body sent whole, and how the body is
   *   encoded.
   * @param isNullable - whether `base` is a params argument that may be `null`.
   * @returns the option, or none when the method sends no body.
   */
  private renderBodyEntry(
    base: string | null,
    fills: IRequestFills,
    isNullable: boolean,
  ): string[] {
    const value =
      this.optionTransportService.renderDefaultedBody(base, fills) ??
      renderPlaceValue(base, fills.body);
    if (value === null || !fills.isFormBody) {
      return renderPlaceEntry(bodyArgument, value, []);
    }
    const source = isNullable && value === base ? `${value} ?? {}` : value;
    return [`${bodyArgument}: stringifyQuery(${source}, queryFormat)`];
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

  /**
   * Writes the value one path parameter contributes to the path: the literal of a constant the SDK
   * fills in, the local of the caller's argument, or `String(local)` for an untyped parameter.
   */
  private renderPathValue(
    parameter: IParameterModel,
    casing: ICasingModel,
    requestScope: ITypeScope,
  ): string {
    if (isParameterFilledBySdk(parameter)) {
      return this.renderFillValue(parameter, requestScope);
    }
    const local = this.parameterBindingService.toLocal(parameter, casing);
    const isUntyped =
      parameter.type.kind === TypeReferenceKind.primitive &&
      parameter.type.primitive === PrimitiveKind.unknown;
    return isUntyped ? `String(${local})` : local;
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
  private renderMember(object: string, name: string, isNullable: boolean): string {
    const key = this.typeScriptNamingService.toPropertyKey(name);
    const chain = isNullable ? '?.' : '.';
    return key === name ? `${object}${chain}${key}` : `${object}${isNullable ? '?.' : ''}[${key}]`;
  }

  /**
   * Writes the `key: value` entries of parameters held in locals (bound from a destructured
   * `params`, or positional): the wire name's key, then the local, the local with its default, or
   * the local, with its default, `JSON.stringify`d for a JSON-content query parameter.
   */
  private renderLocalEntries(fields: readonly IParameterModel[], casing: ICasingModel): string[] {
    return fields.map((parameter) => {
      const key = this.typeScriptNamingService.toPropertyKey(parameter.wireName);
      const local = this.parameterBindingService.toLocal(parameter, casing);
      if (isJsonContentQuery(parameter)) {
        const isDefaulted = parameter.isDefaultSent && parameter.defaultValue !== null;
        return isDefaulted
          ? `${key}: JSON.stringify(${local} === undefined ? ${JSON.stringify(parameter.defaultValue)} : ${local})`
          : `${key}: ${local} === undefined ? undefined : JSON.stringify(${local})`;
      }
      const [sentDefault] = this.renderDefaults([parameter], () => local);
      return sentDefault ?? (key === local ? key : `${key}: ${local}`);
    });
  }
}
