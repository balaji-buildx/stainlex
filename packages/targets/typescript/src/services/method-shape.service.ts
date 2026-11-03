import {
  type ICasingModel,
  type IMethodModel,
  isJsonMediaType,
  ParameterLocation,
  TypeReferenceKind,
  UnmodelledShapeKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { clientHttpHelperMethods } from '../constants/client-http-helpers.constant.js';
import { paramsArgumentByLocation } from '../constants/params-argument-names.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import { reservedLocalNames } from '../constants/reserved-local-names.constant.js';
import type { MethodShapeFactory } from '../interfaces/i-method-shape-factory.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Lists what about one method the TypeScript writer cannot write yet, for
 * `UnwritableShapeFinderService` (design §3C).
 *
 * @remarks
 * Kept beside `ResourceMethodService`, which writes the method, and reads the same rules: the
 * client's HTTP helpers, the params argument names by location, and which parameters the signature
 * requires (`TypeDeclarationService.isRequiredInSignature`).
 */
export class MethodShapeService {
  /**
   * @param typeDeclarationService - says which parameters the signature requires and where the
   *   params fields travel.
   * @param typeScriptNamingService - cases the local name of a params field.
   */
  constructor(
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly typeScriptNamingService: TypeScriptNamingService,
  ) {}

  /**
   * Lists what about one method M0 cannot write: an HTTP verb the client has no helper for, a part
   * the SDK model could not describe (P1, D26), a carried F8 field that would change its output, a
   * body that is not JSON, a body that is not an object, a required constant, a positional
   * parameter outside the path, and params sent in a header or a cookie.
   *
   * @param ownerPath - the dotted resource path, or `client` for a `$client` method.
   * @param method - the method.
   * @param casing - the SDK model's casing, for the local names of params fields.
   * @returns the shapes, in that order. Its types are listed separately, by the type writer.
   */
  listMethodShapes(
    ownerPath: string,
    method: IMethodModel,
    casing: ICasingModel,
  ): IUnwritableShape[] {
    const subject = `method ${ownerPath}.${method.name}`;
    const shape: MethodShapeFactory = (kind, reason, specPointer = method.specPointer) =>
      toUnwritableShape(kind, specPointer, `${subject}: ${reason}`);
    return [
      ...(clientHttpHelperMethods.includes(method.httpMethod)
        ? []
        : [shape(UnwritableShapeKind.httpMethod, `HTTP method ${method.httpMethod}`)]),
      ...method.unmodelledShapes.map(({ kind, specPointer }) =>
        kind === UnmodelledShapeKind.unresolvedReference
          ? shape(
              UnwritableShapeKind.unresolvedReference,
              'a $ref the SDK model cannot follow: to a node outside its components section, a dangling one or a loop',
              specPointer,
            )
          : shape(
              UnwritableShapeKind.jsonBodyWithoutFields,
              'JSON request body with no named fields (a free-form object, one composing a model or a union, or no schema); M0 sends a body as named fields only',
              specPointer,
            ),
      ),
      ...this.listCarriedFieldShapes(method, shape),
      ...this.listBodyShapes(method, shape),
      ...this.listParameterShapes(method, shape),
      ...this.listContentQueryShapes(method, shape),
      ...this.listLocalNameShapes(method, casing, shape),
    ];
  }

  /**
   * Lists the carried F8 fields of a method that would change its TypeScript output before their
   * owner lands: a parameter whose `default` is sent (F19), a request media type `x-stainless-only`
   * keeps from TypeScript (F8). Snippets and examples change nothing here.
   */
  private listCarriedFieldShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    const sentDefaults = method.parameters.filter(
      ({ isDefaultSent, defaultValue }) => isDefaultSent && defaultValue !== null,
    );
    const excludedMediaTypes = method.requestMediaTypes.filter(
      ({ mediaType, excludedTargets }) =>
        mediaType === method.requestMediaType && excludedTargets.includes(typescriptTarget),
    );
    return [
      ...sentDefaults.map(({ wireName, specPointer }) =>
        shape(
          UnwritableShapeKind.sentDefault,
          `sending the default of ${wireName} (x-stainless-useDefault)`,
          specPointer,
        ),
      ),
      ...excludedMediaTypes.map(({ mediaType }) =>
        shape(
          UnwritableShapeKind.excludedMediaType,
          `x-stainless-only leaves TypeScript out of ${mediaType}, and choosing another media type is not written yet`,
        ),
      ),
    ];
  }

  /**
   * Lists a request body or success response that is not JSON, the only body M0 sends and reads,
   * and a body that is not an object, sent as one named parameter (F19).
   *
   * @remarks
   * Without these, a multipart upload would be written with no body parameter and a binary, JSONL
   * or event-stream response typed `void`: code that compiles and cannot work (P1).
   */
  private listBodyShapes(method: IMethodModel, shape: MethodShapeFactory): IUnwritableShape[] {
    const { requestMediaType, responseMediaType, bodyParameterName } = method;
    return [
      ...(requestMediaType === null || isJsonMediaType(requestMediaType)
        ? []
        : [
            shape(
              UnwritableShapeKind.nonJsonRequestBody,
              `request body sent as ${requestMediaType}`,
            ),
          ]),
      ...(responseMediaType === null || isJsonMediaType(responseMediaType)
        ? []
        : [
            shape(
              UnwritableShapeKind.nonJsonResponse,
              `success response sent as ${responseMediaType}`,
            ),
          ]),
      ...(bodyParameterName === null
        ? []
        : [
            shape(
              UnwritableShapeKind.wholeBodyParameter,
              `request body that is not an object, as parameter '${bodyParameterName}'`,
            ),
          ]),
    ];
  }

  /**
   * Lists the query parameters written with `content` instead of `style`, which OpenAPI sends as one
   * string of that media type; the runtime writes a query object as bracketed keys, so sending one
   * would be a silent mis-encoding (P1, F19).
   */
  private listContentQueryShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    return method.parameters
      .filter(
        ({ location, contentMediaType }) =>
          location === ParameterLocation.query && contentMediaType !== null,
      )
      .map(({ wireName, contentMediaType, specPointer }) =>
        shape(
          UnwritableShapeKind.contentSerialisedQuery,
          `query parameter ${wireName} is serialised with content (${contentMediaType ?? ''}), not style`,
          specPointer,
        ),
      );
  }

  /**
   * Lists the parameters the writer cannot place: a required or soft-required constant, which
   * Stainless fills in for the caller (F7, F19); a positional parameter outside the path; and params
   * sent in a header or a cookie, which the parity adaptation keeps out until M2 (F10, F19).
   */
  private listParameterShapes(method: IMethodModel, shape: MethodShapeFactory): IUnwritableShape[] {
    const { parameters } = method;
    const unplacedLocations = this.typeDeclarationService
      .listParamsLocations(parameters, method.paramsComposedModels)
      .filter(
        (location) =>
          location !== ParameterLocation.path && !paramsArgumentByLocation.has(location),
      );
    return [
      ...parameters
        .filter(
          (parameter) =>
            this.typeDeclarationService.isRequiredInSignature(parameter) &&
            parameter.type.kind === TypeReferenceKind.constant,
        )
        .map(({ wireName, specPointer }) =>
          shape(
            UnwritableShapeKind.requiredConstant,
            `required constant parameter '${wireName}'`,
            specPointer,
          ),
        ),
      ...parameters
        .filter(({ isPositional, location }) => isPositional && location !== ParameterLocation.path)
        .map(({ wireName, location, specPointer }) =>
          shape(
            UnwritableShapeKind.positionalOutsidePath,
            `positional ${location} parameter ${wireName}`,
            specPointer,
          ),
        ),
      ...(unplacedLocations.length === 0
        ? []
        : [
            shape(
              UnwritableShapeKind.paramsLocation,
              `params sent in ${unplacedLocations.join(' and ')}`,
            ),
          ]),
    ];
  }

  /**
   * Lists the params fields that would be a local the method cannot declare: a destructured `params`
   * argument binds each path field, and each query field beside a body, to a local named like the
   * path template names it, which must not be a reserved word, a name the method already uses
   * (`params`, `options`, `body`, `query`), a positional parameter, or another field's local. Not
   * renamed: how Stainless renames them is UNCONFIRMED (D38).
   */
  private listLocalNameShapes(
    method: IMethodModel,
    casing: ICasingModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    const { parameters } = method;
    const locations = this.typeDeclarationService.listParamsLocations(
      parameters,
      method.paramsComposedModels,
    );
    if (!this.typeDeclarationService.isParamsDestructured(locations)) {
      return [];
    }
    const hasBody = locations.includes(ParameterLocation.body);
    const takenNames = new Set([
      ...reservedLocalNames,
      ...parameters
        .filter(({ isPositional }) => isPositional)
        .map(({ wireName }) => this.typeScriptNamingService.toCamelCase(wireName, casing)),
    ]);
    const locals = parameters.filter(
      ({ location, isPositional }) =>
        !isPositional &&
        (location === ParameterLocation.path || (hasBody && location === ParameterLocation.query)),
    );
    const shapes: IUnwritableShape[] = [];
    for (const { wireName, specPointer } of locals) {
      const name = this.typeScriptNamingService.toCamelCase(wireName, casing);
      if (takenNames.has(name)) {
        shapes.push(
          shape(
            UnwritableShapeKind.unsafeLocalName,
            `parameter ${wireName} would be the local '${name}', which is reserved or already used in the method`,
            specPointer,
          ),
        );
      }
      takenNames.add(name);
    }
    return shapes;
  }
}
