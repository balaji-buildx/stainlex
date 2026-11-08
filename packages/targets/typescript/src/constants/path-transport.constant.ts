import {
  type IClientModel,
  type IClientOptionModel,
  type IMethodModel,
  type IParameterModel,
  isParameterFilledBySdk,
  OptionTransportLocation,
  ParameterLocation,
} from '@stainlex/sdk-model';

/**
 * Finds the client option a path parameter falls back to: the option whose `send_as_path_param`
 * names its wire name (F10 contract 6). A constant the SDK fills in has none, because it is never
 * the caller's to give.
 *
 * Unconfirmed name.
 *
 * @param parameter - a method parameter.
 * @param client - the client model, whose options are searched.
 * @returns the option, or `undefined` when the parameter is not a path parameter one fills.
 */
export const findPathTransportOption = (
  parameter: IParameterModel,
  client: IClientModel,
): IClientOptionModel | undefined =>
  parameter.location === ParameterLocation.path && !isParameterFilledBySdk(parameter)
    ? client.options.find(
        ({ transport }) =>
          transport?.location === OptionTransportLocation.path &&
          transport.name === parameter.wireName,
      )
    : undefined;

/**
 * Maps a method to the one its TypeScript signature and params type are written from: each path
 * parameter a client option fills is optional, because the call may leave it to the option (ruling
 * N6, D82, UNCONFIRMED). The SDK model's own `isRequired` stays the wire's rule, so the generated
 * tests and examples still pass the value.
 *
 * Unconfirmed name.
 *
 * @param method - a method of the SDK model.
 * @param client - the client model, whose options may fill its path parameters.
 * @returns the method itself when no option fills a path parameter, else a copy.
 */
export const toPathFallbackMethod = (method: IMethodModel, client: IClientModel): IMethodModel =>
  method.parameters.some((parameter) => findPathTransportOption(parameter, client) !== undefined)
    ? {
        ...method,
        parameters: method.parameters.map((parameter) =>
          findPathTransportOption(parameter, client) === undefined
            ? parameter
            : { ...parameter, isRequired: false, isSoftRequired: false },
        ),
      }
    : method;
