import {
  type IMethodModel,
  type IParameterModel,
  ParameterLocation,
  ResponseKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { renderSecurityAlternatives } from '../constants/auth-scheme-shapes.constant.js';
import {
  findResponseModuleTypeName,
  findScalarResponseText,
} from '../constants/method-responses.constant.js';
import { pythonImports } from '../constants/python-imports.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import { findShadowingParameter } from '../constants/request-options.constant.js';
import { verbByHttpMethod } from '../constants/resource-verbs.constant.js';
import { listParameterRefusals } from '../constants/unwritable-shape-rules.constant.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IPythonAnnotation } from '../interfaces/i-python-annotation.js';
import type { IPythonArgument } from '../interfaces/i-python-argument.js';
import type { IPythonHeaderArgument } from '../interfaces/i-python-header-argument.js';
import type { IMethodBodySource } from '../interfaces/i-method-body-source.js';
import type { IMethodShapeReaders } from '../interfaces/i-method-shape-readers.js';
import type { IPythonTypeScope } from '../interfaces/i-python-type-scope.js';
import type { IResourceMethodContext } from '../interfaces/i-resource-method-context.js';
import type { IResourceMethodParts } from '../interfaces/i-resource-method-parts.js';
import type { IResourcePageParts } from '../interfaces/i-resource-page-parts.js';
import type { PythonAnnotationService } from './python-annotation.service.js';
import type { PythonLayoutService } from './python-layout.service.js';

/**
 * Reads one resource method from the SDK model into what its Python is written from, and refuses
 * what no pinned SDK shows.
 *
 * @remarks
 * The shapes are the observed ones (`wiki/03-stainless-reference/python-output-observed-v1-2.md`,
 * topic 6):
 * - each argument takes its parameter's Python name (`toPythonName`): O writes a camelCase path
 *   parameter `agencyID` as `agency_id`, in the path template too (`O resources/agency.py:45,69@b90fe1f`),
 *   and a camelCase query parameter `latSpan` as `lat_span`, its params field keeping the wire name
 *   as its alias (`O resources/stops_for_location.py:48,94`,
 *   `types/stops_for_location_list_params.py:16@b90fe1f`; task 476). A body field is not cased: no
 *   pinned Python SDK shows a camelCase one (UNCONFIRMED);
 * - the path parameters are positional `str` arguments (`O resources/agency.py:45@b90fe1f`); the
 *   others are keyword-only, the required ones first, then the optional ones in spec order
 *   (`O resources/arrival_and_departure.py:52-56@b90fe1f`, `I resources/rerankings.py:50-56@12b6674`;
 *   the order within each group is UNCONFIRMED, as for the params fields, task 409); a header list
 *   comes after them all (`A resources/models.py:48,95@40155da`, task 478);
 * - the path is `path_template("/x/{name}", name=name)` with each placeholder renamed to its
 *   argument (`O resources/agency.py:69@b90fe1f`), or a plain string without path parameters
 *   (`I resources/embeddings.py:102@12b6674`);
 * - the keyword arguments travel as `query=` for a query (`O resources/arrival_and_departure.py:85@b90fe1f`)
 *   or as `body=` for a JSON body (`I resources/embeddings.py:103@12b6674`);
 * - the response is a declared model, passed as `cast_to` (`O resources/agency.py:73@b90fe1f`), or the
 *   page a paginated method returns (`ResourcePagePartsService`, task 434), or, task 436, a list or
 *   map response's alias (`findResponseAliasName`,
 *   `H resources/workspaces/workspaces.py:54,298,334@9be4f05`), task 477, an inline object's class
 *   (`findResponseClassName`, `O resources/current_time.py:17,51,58@b90fe1f`), `object` for a schema-less one or
 *   `str` for a plain string (`findScalarResponseText`), or `None` for one with no content
 *   (`UploadBodyService.readResponse`).
 *
 * Refused (`Unsupported/NotYetWritten`, UNCONFIRMED unless an owner is named): any other response
 * that is not a declared JSON model (another scalar, a union, a nullable one, an inline object of no
 * properties, a map or two composed models), as
 * the pinned SDKs write none; an HTTP verb the resource base does
 * not bind; a body `UploadBodyService` refuses; a cookie parameter, a header parameter other than a list written as A writes `betas` (`isJoinedHeaderList`, task 478; a header the client sends is left out by `listWrittenParameters`), two such header lists, a positional parameter that is
 * not a string path parameter, a path parameter that is not positional; a name Python does not take
 * once cased (a keyword, or a body field that is no snake_case name), two parameters of one Python
 * name, or a wire name with a dot or a hyphen; a default sent by `x-stainless-useDefault`, which
 * no pinned Python SDK shows (task 425, re-owned on F22); a name a request option has (task 417); query and
 * body parameters together; and the streams
 * `ResourceStreamPartsService` refuses.
 */
export class ResourceMethodPartsService {
  /**
   * @param pythonAnnotationService - types each argument and the response.
   * @param pythonLayoutService - names the params module and the response model's module.
   * @param readers - read the stream a param switches on, a body that is not JSON (and a binary or
   *   text response), and the page a paginated method returns.
   */
  constructor(
    private readonly pythonAnnotationService: PythonAnnotationService,
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly readers: IMethodShapeReaders,
  ) {}

  /**
   * Reads one method.
   *
   * @param method - the method, not excluded from Python.
   * @param context - the written models, and whether the method is the async twin's.
   * @returns its parts.
   * @throws UnwritableSdkModelException for a shape the writer does not write yet.
   */
  readMethodParts(method: IMethodModel, context: IResourceMethodContext): IResourceMethodParts {
    const { modelsByName, typesDirectory, casing } = context;
    const paramsTypeName = this.pythonLayoutService.findParamsTypeName(method, modelsByName);
    const paramsModulePath =
      paramsTypeName === null
        ? null
        : this.pythonLayoutService.toMethodParamsModulePath(typesDirectory, paramsTypeName, casing);
    const scope: IPythonTypeScope = {
      side: PythonTypeSide.argument,
      modelsByName,
      casing,
      subject: `method ${method.name}`,
      nestedClassModule: paramsModulePath?.join('.') ?? null,
    };
    const parameters = this.pythonLayoutService.listWrittenParameters(method);
    this.assertWritableParameters(method, parameters, context, scope);
    const pathArgumentNames = this.listPathParameters(parameters).map(({ name }) => name);
    const keywordArguments = this.listKeywordArguments(parameters, scope);
    if (keywordArguments.length > 0 && paramsModulePath === null) {
      this.refuse(scope, 'keyword arguments with no params type');
    }
    const page = this.readers.resourcePagePartsService.findPageParts(method, context, scope);
    const stream = this.readers.resourceStreamPartsService.findStreamParts(method, {
      pathArgumentNames,
      keywordArguments,
      scope,
    });
    const bodyParts = this.readBodyParts(
      method,
      { parameters, keywordArguments, context, scope },
      page,
    );
    const verb = this.requireVerb(method, scope);
    return {
      name: method.name,
      isAsync: context.isAsync,
      verb,
      pathArgumentNames,
      path: this.toPath(method, parameters, scope),
      keywordArguments,
      headerArguments: this.listHeaderArguments(parameters, scope),
      paramsLocation: this.findParamsLocation(parameters, scope),
      paramsModuleImport:
        paramsModulePath === null
          ? null
          : this.pythonLayoutService.toModuleImport(paramsModulePath),
      paramsTypeName,
      ...bodyParts,
      securityArgument: this.toSecurityArgument(method, context),
      hasIdempotencyKey: this.takesIdempotencyKey(verb, context),
      stream,
      page,
    };
  }

  /**
   * Reads what the call sends and receives besides JSON: its upload, its binary or text response,
   * and so what it returns: that response, the page of a paginated method, the JSON Lines decoder,
   * or the declared model.
   */
  private readBodyParts(
    method: IMethodModel,
    source: IMethodBodySource,
    page: IResourcePageParts | null,
  ): Pick<
    IResourceMethodParts,
    'upload' | 'bodyResponse' | 'response' | 'castTo' | 'isJsonLinesStream'
  > {
    const { parameters, keywordArguments, context, scope } = source;
    const { uploadBodyService, resourceStreamPartsService } = this.readers;
    const upload = uploadBodyService.readBody({
      method,
      parameters,
      keywordArguments,
      arrayFormat: context.arrayFormat,
      scope,
    });
    const bodyResponse = uploadBodyService.readResponse(method, context.isAsync, scope);
    const jsonLinesResponse = resourceStreamPartsService.findJsonLinesResponse(method, source);
    const response =
      bodyResponse?.response ??
      page?.returnType ??
      jsonLinesResponse ??
      this.toResponse(method, scope, context.typesDirectory);
    return {
      upload,
      bodyResponse,
      response,
      castTo: bodyResponse?.castTo ?? response,
      isJsonLinesStream: jsonLinesResponse !== null,
    };
  }

  /**
   * Refuses each parameter `assertWritableParameter` refuses, in order, then one that shadows a
   * request option (`assertNoShadowingParameter`).
   */
  private assertWritableParameters(
    method: IMethodModel,
    parameters: readonly IParameterModel[],
    context: IResourceMethodContext,
    scope: IPythonTypeScope,
  ): void {
    parameters.forEach((parameter, index) =>
      this.assertWritableParameter(
        parameter,
        parameters.findIndex(({ name }) => name === parameter.name) !== index,
        scope,
      ),
    );
    this.assertNoShadowingParameter(method, parameters, context, scope);
  }

  /**
   * Refuses a parameter whose argument no pinned SDK shows (see the class remarks), and one written
   * under the Python name of an earlier parameter (`fooBar` beside `foo_bar`), which the signature
   * would declare twice: no pinned SDK shows how Stainless tells them apart (UNCONFIRMED, task 476).
   *
   * @param parameter - the parameter, named as written.
   * @param isNameTaken - whether an earlier parameter is written under its name.
   * @param scope - the method, which a refusal names.
   * @throws UnwritableSdkModelException for such a parameter.
   */
  private assertWritableParameter(
    parameter: IParameterModel,
    isNameTaken: boolean,
    scope: IPythonTypeScope,
  ): void {
    const refusals = listParameterRefusals(
      parameter,
      isNameTaken,
      scope.modelsByName,
      scope.nestedClassModule,
    );
    const refusal = refusals.find(({ isRefused }) => isRefused);
    if (refusal !== undefined) {
      this.refuse(scope, `parameter ${parameter.wireName}: ${refusal.reason}`);
    }
  }

  /**
   * Refuses a method with a parameter named after a request option (`findShadowingParameter`),
   * which `Python/RequestParamShadowsDefault` reports beside the refusal (task 417).
   *
   * @throws UnwritableSdkModelException for such a method.
   */
  private assertNoShadowingParameter(
    method: IMethodModel,
    parameters: readonly IParameterModel[],
    context: IResourceMethodContext,
    scope: IPythonTypeScope,
  ): void {
    const parameter = findShadowingParameter(method, parameters, context.hasIdempotencyHeader);
    if (parameter !== null) {
      this.refuse(
        scope,
        `parameter ${parameter.wireName}: the name of the request option ${parameter.name}`,
      );
    }
  }

  /** The positional path parameters, in path order: a raw body's positional parameter is not one. */
  private listPathParameters(parameters: readonly IParameterModel[]): IParameterModel[] {
    return parameters.filter(
      ({ isPositional, location }) => isPositional && location === ParameterLocation.path,
    );
  }

  /** The keyword-only arguments, each typed for an argument, the required ones first. */
  private listKeywordArguments(
    parameters: readonly IParameterModel[],
    scope: IPythonTypeScope,
  ): IPythonArgument[] {
    const keywordArguments = parameters
      .filter(
        ({ isPositional, location }) => !isPositional && location !== ParameterLocation.header,
      )
      .map(({ name, type, isRequired }) => ({
        name,
        annotation: this.pythonAnnotationService.toAnnotation(type, scope),
        isRequired,
      }));
    return [
      ...keywordArguments.filter(({ isRequired }) => isRequired),
      ...keywordArguments.filter(({ isRequired }) => !isRequired),
    ];
  }

  /**
   * The header arguments, each typed for an argument (`A resources/models.py:48@40155da`): one at
   * most, as no pinned SDK shows a method sending two (UNCONFIRMED).
   *
   * @throws UnwritableSdkModelException for two or more.
   */
  private listHeaderArguments(
    parameters: readonly IParameterModel[],
    scope: IPythonTypeScope,
  ): IPythonHeaderArgument[] {
    const headers = parameters.filter(({ location }) => location === ParameterLocation.header);
    if (headers.length > 1) {
      this.refuse(scope, 'two header parameters, which no pinned SDK shows');
    }
    return headers.map(({ name, wireName, type }) => ({
      name,
      wireName,
      annotation: this.pythonAnnotationService.toAnnotation(type, scope),
      isRequired: false,
    }));
  }

  /**
   * Where the keyword arguments travel.
   *
   * @throws UnwritableSdkModelException for query and body parameters together.
   */
  private findParamsLocation(
    parameters: readonly IParameterModel[],
    scope: IPythonTypeScope,
  ): ParameterLocation | null {
    const locations = new Set(
      parameters
        .filter(
          ({ isPositional, location }) => !isPositional && location !== ParameterLocation.header,
        )
        .map(({ location }) => location),
    );
    if (locations.size > 1) {
      this.refuse(scope, 'query and body parameters together');
    }
    const [location] = locations;
    return location ?? null;
  }

  /**
   * Whether the method takes an `idempotency_key`: the client has an idempotency header and the call
   * is not a GET (F12 contract 7).
   */
  private takesIdempotencyKey(verb: string, context: IResourceMethodContext): boolean {
    return context.hasIdempotencyHeader && verb !== '_get';
  }

  /**
   * The resource base's verb for the method's HTTP method.
   *
   * @throws UnwritableSdkModelException for a verb the base does not bind.
   */
  private requireVerb(method: IMethodModel, scope: IPythonTypeScope): string {
    return (
      verbByHttpMethod.get(method.httpMethod) ??
      this.refuse(
        scope,
        `the HTTP verb ${method.httpMethod}, which the resource base does not bind`,
      )
    );
  }

  /**
   * The path the call passes: a `path_template` call naming each placeholder by its argument, or
   * the path as a string literal when it has none.
   *
   * @throws UnwritableSdkModelException, as an internal guard, for a placeholder no positional
   *   parameter fills.
   */
  private toPath(
    method: IMethodModel,
    parameters: readonly IParameterModel[],
    scope: IPythonTypeScope,
  ): IPythonAnnotation {
    const positional = this.listPathParameters(parameters);
    if (positional.length === 0) {
      return { text: JSON.stringify(method.path), imports: [] };
    }
    const template = method.path.replace(/\{([^}]+)\}/g, (_, wireName: string) => {
      const parameter = positional.find((candidate) => candidate.wireName === wireName);
      return `{${parameter?.name ?? this.refuse(scope, `a path placeholder ${wireName} no positional parameter fills`)}}`;
    });
    const fills = positional.map(({ name }) => `${name}=${name}`).join(', ');
    return {
      text: `path_template(${JSON.stringify(template)}, ${fills})`,
      imports: [pythonImports.pathTemplate],
    };
  }

  /** The `security=` argument of the call: the method's alternatives under per-endpoint security. */
  private toSecurityArgument(method: IMethodModel, context: IResourceMethodContext): string | null {
    return context.isPerEndpointSecurity
      ? renderSecurityAlternatives(method.securityAlternatives)
      : null;
  }

  /**
   * What the response is read as: its alias or inline object's class (imported from its module),
   * `object` for a schema-less one, or the declared model and its import.
   *
   * @param typesDirectory - the `types/` package of the method's resource, where an alias is.
   * @throws UnwritableSdkModelException for any other response.
   */
  private toResponse(
    method: IMethodModel,
    scope: IPythonTypeScope,
    typesDirectory: readonly string[],
  ): IPythonAnnotation {
    const typeName = findResponseModuleTypeName(method);
    if (typeName !== null) {
      const modulePath = this.pythonLayoutService.toMethodResponseModulePath(
        typesDirectory,
        typeName,
        scope.casing,
      );
      return {
        text: typeName,
        imports: [{ module: modulePath.join('.'), name: typeName, isPackageModule: true }],
      };
    }
    const scalarText = findScalarResponseText(method);
    return scalarText === null
      ? this.toModelResponse(method, scope)
      : { text: scalarText, imports: [] };
  }

  /**
   * The declared model the response is read as, and its import.
   *
   * @throws UnwritableSdkModelException for any other response.
   */
  private toModelResponse(method: IMethodModel, scope: IPythonTypeScope): IPythonAnnotation {
    const { responseType } = method;
    const isJson = method.responseKind === ResponseKind.json || method.streaming !== null;
    const isDeclaredModel =
      responseType?.kind === TypeReferenceKind.model &&
      !responseType.isNullable &&
      scope.modelsByName.has(responseType.name);
    if (!isJson || !isDeclaredModel || method.responseEnvelopeProperty !== null) {
      return this.refuse(scope, 'a response that is not a declared model');
    }
    return this.pythonAnnotationService.toAnnotation(responseType, {
      ...scope,
      side: PythonTypeSide.model,
    });
  }

  /** Refuses a shape the writer does not write yet. */
  private refuse(scope: IPythonTypeScope, reason: string): never {
    throw new UnwritableSdkModelException(pythonTarget, scope.subject, reason);
  }
}
