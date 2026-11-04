import {
  type ICasingModel,
  type IMediaTypeModel,
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  isJsonMediaType,
  isParameterFilledBySdk,
  ParameterLocation,
  type TypeReference,
  TypeReferenceKind,
  UnmodelledShapeKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { clientHttpHelperMethods } from '../constants/client-http-helpers.constant.js';
import { paramsArgumentByLocation } from '../constants/params-argument-names.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import {
  methodLocalNames,
  reservedLocalNames,
} from '../constants/reserved-local-names.constant.js';
import type { MethodShapeFactory } from '../interfaces/i-method-shape-factory.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The refusal each kind of part the SDK model could not describe becomes. */
const unwritableKindByUnmodelledKind: Readonly<Record<UnmodelledShapeKind, UnwritableShapeKind>> = {
  [UnmodelledShapeKind.jsonBodyWithoutFields]: UnwritableShapeKind.jsonBodyWithoutFields,
};

/**
 * Lists what about one method the TypeScript writer cannot write yet, for
 * `UnwritableShapeFinderService` (design §3C).
 *
 * @remarks
 * Kept beside `ResourceMethodService`, which writes the method, and reads the same rules: the
 * client's HTTP helpers, the params argument names by location, and which parameters the signature
 * requires (`isParameterRequiredInSignature`).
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
   * Lists what about one method the writer cannot write: an HTTP verb the client has no helper for,
   * a part the SDK model could not describe (P1, D26), a carried F8 field that would change its
   * output, a body that is not JSON, params sent in a header or a cookie, a local name the method
   * cannot declare, and two params fields of one name.
   *
   * @param ownerPath - the dotted resource path, or `client` for a `$client` method.
   * @param method - the method.
   * @param casing - the SDK model's casing, for the local names of params fields.
   * @param scope - every declared model, which a path parameter's type is followed through.
   * @returns the shapes, in that order. Its types are listed separately, by the type writer.
   */
  listMethodShapes(
    ownerPath: string,
    method: IMethodModel,
    casing: ICasingModel,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    const subject = `method ${ownerPath}.${method.name}`;
    const shape: MethodShapeFactory = (kind, reason, specPointer = method.specPointer) =>
      toUnwritableShape(kind, specPointer, `${subject}: ${reason}`);
    return [
      ...(clientHttpHelperMethods.includes(method.httpMethod)
        ? []
        : [shape(UnwritableShapeKind.httpMethod, `HTTP method ${method.httpMethod}`)]),
      ...method.unmodelledShapes.map(({ kind, specPointer }) =>
        shape(
          unwritableKindByUnmodelledKind[kind],
          'JSON request body with no schema, with properties or composed models beside additionalProperties, or with no property; no params object carries it yet',
          specPointer,
        ),
      ),
      ...this.listCarriedFieldShapes(method, shape),
      ...this.listBodyShapes(method, shape),
      ...this.listParameterShapes(method, shape),
      ...this.listContentParameterShapes(method, shape),
      ...this.listPathTypeShapes(method, shape, scope),
      ...this.listLocalNameShapes(method, casing, shape),
      ...this.listDuplicateFieldShapes(method, shape),
    ];
  }

  /**
   * Lists the carried F8 fields of a method that would change its TypeScript output before their
   * owner lands: the request or success response media type `x-stainless-only` keeps from
   * TypeScript, since choosing another one needs a non-JSON encoder (F15). Snippets and examples
   * change nothing here.
   */
  private listCarriedFieldShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    return [
      ...this.listExcludedMediaTypes(method.requestMediaTypes, method.requestMediaType).map(
        (mediaType) =>
          shape(
            UnwritableShapeKind.excludedMediaType,
            `x-stainless-only leaves TypeScript out of ${mediaType}, and choosing another media type is not written yet`,
          ),
      ),
      ...this.listExcludedMediaTypes(method.responseMediaTypes, method.responseMediaType).map(
        (mediaType) =>
          shape(
            UnwritableShapeKind.excludedResponseMediaType,
            `x-stainless-only leaves TypeScript out of the ${mediaType} response, and reading another media type is not written yet`,
          ),
      ),
    ];
  }

  /**
   * Lists the chosen media type when its `x-stainless-only` leaves TypeScript out.
   *
   * @param mediaTypes - a body's media types, `IMethodModel.requestMediaTypes` or `responseMediaTypes`.
   * @param chosen - the one the body is sent as, or `null` for no body.
   * @returns the chosen media type, or none.
   */
  private listExcludedMediaTypes(
    mediaTypes: readonly IMediaTypeModel[],
    chosen: string | null,
  ): string[] {
    return mediaTypes
      .filter(
        ({ mediaType, excludedTargets }) =>
          mediaType === chosen && excludedTargets.includes(typescriptTarget),
      )
      .map(({ mediaType }) => mediaType);
  }

  /**
   * Lists a request body or success response that is not JSON, the only body the writer sends and
   * reads.
   *
   * @remarks
   * Without these, a multipart upload would be written with no body parameter and a binary, JSONL
   * or event-stream response typed `void`: code that compiles and cannot work (P1).
   */
  private listBodyShapes(method: IMethodModel, shape: MethodShapeFactory): IUnwritableShape[] {
    const { requestMediaType, responseMediaType } = method;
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
    ];
  }

  /**
   * Lists the query and path parameters written with `content` instead of `style`, which OpenAPI
   * sends as one string of that media type; the runtime writes a query object as bracketed keys
   * and a path parameter through `encodeURIComponent`, so sending one would be a silent
   * mis-encoding (P1, F19). A header parameter is refused whatever its serialisation
   * (`paramsLocation`).
   */
  private listContentParameterShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    return method.parameters
      .filter(
        ({ location, contentMediaType }) =>
          (location === ParameterLocation.query || location === ParameterLocation.path) &&
          contentMediaType !== null,
      )
      .map(({ location, wireName, contentMediaType, specPointer }) =>
        shape(
          UnwritableShapeKind.contentSerialisedParameter,
          `${location} parameter ${wireName} is serialised with content (${contentMediaType ?? ''}), not style`,
          specPointer,
        ),
      );
  }

  /**
   * Lists the path parameters that are a list or an object: a URL segment is one scalar, and no
   * Stainless source says how a list or an object is serialised into one, so the writer refuses it
   * rather than invent a serialisation (F19). A path parameter the SDK fills in is a constant.
   */
  private listPathTypeShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    return method.parameters
      .filter(({ location }) => location === ParameterLocation.path)
      .flatMap(({ wireName, type, specPointer }) => {
        const nonScalar = this.describeNonScalarType(type, scope.definitions, new Set());
        return nonScalar === null
          ? []
          : [
              shape(
                UnwritableShapeKind.pathParameterType,
                `path parameter ${wireName} is ${nonScalar}, which no URL segment carries without a serialisation Stainless does not document`,
                specPointer,
              ),
            ];
      });
  }

  /**
   * Says whether a type is a list or an object, following a reference to a declared model and its
   * aliases to what it is.
   *
   * @param type - the type.
   * @param definitions - every declared model, by name.
   * @param visited - the models already followed, which ends an alias cycle.
   * @returns `a list`, `an object`, or `null` for a scalar, an enum, a model that is not found and
   *   anything else a URL segment can hold.
   */
  private describeNonScalarType(
    type: TypeReference,
    definitions: ReadonlyMap<string, IModelDefinition>,
    visited: Set<string>,
  ): string | null {
    if (type.kind === TypeReferenceKind.array) {
      return 'a list';
    }
    if (type.kind === TypeReferenceKind.object) {
      return 'an object';
    }
    if (type.kind === TypeReferenceKind.union) {
      return (
        type.variants
          .map((variant) => this.describeNonScalarType(variant.type, definitions, new Set(visited)))
          .find((described) => described !== null) ?? null
      );
    }
    return type.kind === TypeReferenceKind.model
      ? this.describeNonScalarModel(type.name, definitions, visited)
      : null;
  }

  /**
   * Says whether a declared model is a list or an object, following its alias to its target.
   *
   * @param name - the model's name.
   * @param definitions - every declared model, by name.
   * @param visited - the models already followed, which ends an alias cycle.
   * @returns `a list`, `an object`, or `null` for a scalar, an enum or a model that is not found.
   */
  private describeNonScalarModel(
    name: string,
    definitions: ReadonlyMap<string, IModelDefinition>,
    visited: Set<string>,
  ): string | null {
    const definition = definitions.get(name);
    if (definition === undefined || visited.has(name)) {
      return null;
    }
    visited.add(name);
    if (definition.aliasOf !== null) {
      return this.describeNonScalarModel(definition.aliasOf, definitions, visited);
    }
    return definition.nonObjectType === null
      ? 'an object'
      : this.describeNonScalarType(definition.nonObjectType, definitions, visited);
  }

  /**
   * Lists the parameters the writer cannot place: params, or constants the SDK fills in, sent in a
   * header or a cookie, which the parity adaptation keeps out until M2 (F10, F19). A positional
   * header or cookie parameter is one of them.
   */
  private listParameterShapes(method: IMethodModel, shape: MethodShapeFactory): IUnwritableShape[] {
    const { parameters } = method;
    const sentLocations = [
      ...this.typeDeclarationService.listParamsLocations(parameters, method.paramsComposedModels),
      ...parameters
        .filter((parameter) => isParameterFilledBySdk(parameter) || parameter.isPositional)
        .map(({ location }) => location),
    ];
    const unplacedLocations = [...new Set(sentLocations)].filter(
      (location) => location !== ParameterLocation.path && !paramsArgumentByLocation.has(location),
    );
    return unplacedLocations.length === 0
      ? []
      : [
          shape(
            UnwritableShapeKind.paramsLocation,
            `params sent in ${unplacedLocations.join(' and ')}`,
          ),
        ];
  }

  /**
   * Lists the parameters that would be a local the method cannot declare. Each positional argument,
   * the whole body included, is a local, and a destructured `params` argument binds each path
   * field, each query field beside a body, and each renamed field to one. A local must not be a
   * reserved word, a name the method already uses (`options`, the params argument, and `body` and
   * `query` beside a destructured one, ruling T37-a), or another parameter's local. Each is named like
   * `IParameterModel.name`. Not renamed: how Stainless renames them is UNCONFIRMED (D38).
   */
  private listLocalNameShapes(
    method: IMethodModel,
    casing: ICasingModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    const positional = method.parameters.filter(
      (parameter) => parameter.isPositional && !isParameterFilledBySdk(parameter),
    );
    const freeNames = this.listFreeArgumentNames(method);
    const takenNames = new Set<string>();
    const shapes: IUnwritableShape[] = [];
    for (const { name, specPointer } of [...positional, ...this.listBoundFields(method)]) {
      const local = this.typeScriptNamingService.toCamelCase(name, casing);
      const isReserved = reservedLocalNames.has(local) && !freeNames.includes(local);
      if (isReserved || takenNames.has(local)) {
        shapes.push(
          shape(
            UnwritableShapeKind.unsafeLocalName,
            `parameter ${name} would be the local '${local}', which is reserved or already used in the method`,
            specPointer,
          ),
        );
      }
      takenNames.add(local);
    }
    return shapes;
  }

  /**
   * Lists the params fields a destructured `params` argument binds to locals: each path field, each
   * query field beside a body, and each renamed field. None when the argument is not destructured.
   */
  private listBoundFields(method: IMethodModel): IParameterModel[] {
    const fields = this.typeDeclarationService.listParamsFields(method.parameters);
    const locations = this.typeDeclarationService.listParamsLocations(
      method.parameters,
      method.paramsComposedModels,
    );
    if (!this.typeDeclarationService.isParamsDestructured(locations, fields)) {
      return [];
    }
    const hasBody = locations.includes(ParameterLocation.body);
    return fields.filter(
      ({ location, name, wireName }) =>
        location === ParameterLocation.path ||
        (hasBody && location === ParameterLocation.query) ||
        name !== wireName,
    );
  }

  /**
   * Lists the names a method's own code would use that this method leaves free: `params`, `body`
   * and `query` when the params argument is neither of them and is not destructured.
   */
  private listFreeArgumentNames(method: IMethodModel): string[] {
    const fields = this.typeDeclarationService.listParamsFields(method.parameters);
    const locations = this.typeDeclarationService.listParamsLocations(
      method.parameters,
      method.paramsComposedModels,
    );
    const [location] = locations;
    if (this.typeDeclarationService.isParamsDestructured(locations, fields)) {
      return [];
    }
    const argument = location === undefined ? null : paramsArgumentByLocation.get(location);
    return methodLocalNames.filter((name) => name !== argument && name !== 'options');
  }

  /**
   * Lists the params fields that share a name with an earlier one, as a field renamed by
   * `x-stainless-param` to another field's name would: the params type would hold one key twice
   * (F21, UNCONFIRMED how Stainless resolves it).
   */
  private listDuplicateFieldShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    const fields = this.typeDeclarationService.listParamsFields(method.parameters);
    return fields.flatMap(({ name, wireName, specPointer }, index) => {
      const first = fields.find((other) => other.name === name);
      return first === undefined || fields.indexOf(first) === index
        ? []
        : [
            shape(
              UnwritableShapeKind.unsafeLocalName,
              `parameters ${first.wireName} and ${wireName} would both be the params field '${name}'`,
              specPointer,
            ),
          ];
    });
  }
}
