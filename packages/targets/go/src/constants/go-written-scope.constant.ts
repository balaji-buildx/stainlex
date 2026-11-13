import {
  HttpMethod,
  type IMethodModel,
  type IParameterModel,
  type IPropertyModel,
  type IResourceModel,
  isParameterFilledBySdk,
  ParameterLocation,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { goTarget } from './go-target.constant.js';

/**
 * The owner every shape the Go skeleton refuses names: F23's writer, built in M5 (phase 2 plan).
 */
export const goShapeOwner = 'F23 (M5)';

/**
 * The HTTP verbs the skeleton writes, through `http.Method<Verb>` (H:image.go:53@8dd4897); the rest
 * are refused.
 */
export const writtenHttpMethods: ReadonlyMap<HttpMethod, string> = new Map([
  [HttpMethod.get, 'http.MethodGet'],
  [HttpMethod.post, 'http.MethodPost'],
  [HttpMethod.put, 'http.MethodPut'],
  [HttpMethod.patch, 'http.MethodPatch'],
  [HttpMethod.delete, 'http.MethodDelete'],
]);

/**
 * The `http.Method<Verb>` constant of a method the shape finder let through.
 *
 * @param method - a written method.
 * @returns the constant, for example `http.MethodGet`.
 * @throws UnwritableSdkModelException for a verb the skeleton refuses (a missed shape).
 */
export const requireHttpMethodConstant = (method: IMethodModel): string => {
  const constant = writtenHttpMethods.get(method.httpMethod);
  if (constant === undefined) {
    throw new UnwritableSdkModelException(goTarget, `method ${method.name}`, 'its HTTP verb');
  }
  return constant;
};

/**
 * The resources the Go target writes: the top-level ones not excluded from it, in config order.
 *
 * @param resources - the SDK model's resources.
 * @returns the written resources.
 */
export const listWrittenResources = (resources: readonly IResourceModel[]): IResourceModel[] =>
  resources.filter(({ excludedTargets }) => !excludedTargets.includes(goTarget));

/**
 * The methods of a resource the Go target writes: those not excluded from it, in config order.
 *
 * @param methods - a resource's methods.
 * @returns the written methods.
 */
export const listWrittenMethods = (methods: readonly IMethodModel[]): IMethodModel[] =>
  methods.filter(({ excludedTargets }) => !excludedTargets.includes(goTarget));

/**
 * A method's path arguments, in path order: its path parameters the SDK does not fill itself.
 *
 * @param method - a written method.
 * @returns the parameters.
 */
export const listPathArguments = (method: IMethodModel): IParameterModel[] =>
  method.parameters
    .filter(
      (parameter) =>
        parameter.location === ParameterLocation.path && !isParameterFilledBySdk(parameter),
    )
    .sort(
      (first, second) =>
        method.path.indexOf(`{${first.wireName}}`) - method.path.indexOf(`{${second.wireName}}`),
    );

/**
 * A method's JSON body fields: its body parameters the SDK does not fill itself and Go does not
 * exclude (`x-stainless-skip`).
 *
 * @param method - a written method.
 * @returns the parameters, in model order.
 */
export const listBodyFields = (method: IMethodModel): IParameterModel[] =>
  method.parameters.filter(
    (parameter) =>
      parameter.location === ParameterLocation.body &&
      !isParameterFilledBySdk(parameter) &&
      !parameter.excludedTargets.includes(goTarget),
  );

/**
 * The properties a model's response struct declares: those Go does not exclude, less the
 * write-only ones, which the server never returns (F19).
 *
 * @remarks
 * A Go SDK declares a response struct and a params form apart, so each side drops what it never
 * carries; the SDK model keeps both markers on a declared model for that (D79). No pinned Go SDK
 * shows a spec with either marker, so the drop is UNCONFIRMED against Stainless's output.
 *
 * @param properties - a declared model's properties.
 * @returns the properties, in model order.
 */
export const listResponseProperties = (properties: readonly IPropertyModel[]): IPropertyModel[] =>
  properties.filter(
    ({ excludedTargets, isWriteOnly }) => !excludedTargets.includes(goTarget) && !isWriteOnly,
  );

/**
 * The properties a model's params form declares: those Go does not exclude, less the read-only
 * ones, which a request never sends (F19; UNCONFIRMED as `listResponseProperties` is).
 *
 * @param properties - a declared model's properties.
 * @returns the properties, in model order.
 */
export const listRequestProperties = (properties: readonly IPropertyModel[]): IPropertyModel[] =>
  properties.filter(
    ({ excludedTargets, isReadOnly }) => !excludedTargets.includes(goTarget) && !isReadOnly,
  );
