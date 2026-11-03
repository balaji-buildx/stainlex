import {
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
import type { MethodShapeFactory } from '../interfaces/i-method-shape-factory.js';
import type { TypeDeclarationService } from './type-declaration.service.js';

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
   * @param typeDeclarationService - says which parameters the signature requires.
   */
  constructor(private readonly typeDeclarationService: TypeDeclarationService) {}

  /**
   * Lists what about one method M0 cannot write: an HTTP verb the client has no helper for, a part
   * the SDK model could not describe (P1, D26), a carried F8 field that would change its output, a
   * body that is not JSON, a body that is not an object, a required constant, a positional
   * parameter outside the path, and params with no argument or type to send them as.
   *
   * @param ownerPath - the dotted resource path, or `client` for a `$client` method.
   * @param method - the method.
   * @returns the shapes, in that order. Its types are listed separately, by the type writer.
   */
  listMethodShapes(ownerPath: string, method: IMethodModel): IUnwritableShape[] {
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
    ];
  }

  /**
   * Lists the carried F8 fields of a method that would change its TypeScript output before their
   * owner lands: a parameter whose `default` is sent (F19), a request media type `x-stainless-only`
   * keeps from TypeScript (F8), and a TypeScript naming override (F7). Snippets and examples change
   * nothing here.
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
      ...(method.namingOverrides.some(({ target }) => target === typescriptTarget)
        ? [
            shape(
              UnwritableShapeKind.namingOverride,
              'an x-stainless-naming override for typescript',
            ),
          ]
        : []),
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
   * Lists the parameters M0 cannot place: a required or soft-required constant, which Stainless
   * fills in for the caller (F7, F19); a positional parameter outside the path; a path parameter
   * in the params object, as a method with two path parameters has (F6); params sent in a header,
   * a cookie or in more than one place; and params with no params type name.
   */
  private listParameterShapes(method: IMethodModel, shape: MethodShapeFactory): IUnwritableShape[] {
    const { parameters } = method;
    const fields = parameters.filter(({ isPositional }) => !isPositional);
    const pathFields = fields.filter(({ location }) => location === ParameterLocation.path);
    const composedLocations =
      method.paramsComposedModels.length > 0 ? [ParameterLocation.body] : [];
    const locations = [
      ...new Set([...fields.map(({ location }) => location), ...composedLocations]),
    ].filter((location) => location !== ParameterLocation.path);
    const isPlaced =
      locations.length <= 1 &&
      locations.every((location) => paramsArgumentByLocation.has(location));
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
      ...(pathFields.length === 0
        ? []
        : [
            shape(
              UnwritableShapeKind.nonPositionalPathParameter,
              `path parameter ${pathFields.map(({ wireName }) => wireName).join(', ')} in the params object`,
            ),
          ]),
      ...(isPlaced
        ? []
        : [shape(UnwritableShapeKind.paramsLocation, `params sent in ${locations.join(' and ')}`)]),
      ...(fields.length === 0 || method.paramsTypeName !== null
        ? []
        : [
            shape(
              UnwritableShapeKind.unnamedParams,
              'non-positional parameters without a params type name',
            ),
          ]),
    ];
  }
}
