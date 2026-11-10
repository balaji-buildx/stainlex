import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';

/**
 * Whether the method signature requires a parameter: it is required on the wire, or soft-required,
 * which the signature requires without the wire enforcing it (F6). The one rule every params field,
 * params argument and generated test follows.
 *
 * @param parameter - the parameter.
 * @returns whether the caller must pass it.
 */
export const isParameterRequiredInSignature = (
  parameter: Pick<IParameterModel, 'isRequired' | 'isSoftRequired'>,
): boolean => parameter.isRequired || parameter.isSoftRequired;

/**
 * Whether the SDK fills a parameter in and leaves it out of the signature: a required or
 * soft-required `x-stainless-const` constant (F19 rule 6). Any other constant, a 3.1 `const` or an
 * unmarked one-member enum, is a literal-typed field the caller passes.
 *
 * @param parameter - the parameter.
 * @returns whether the SDK sends the constant itself.
 */
export const isParameterFilledBySdk = (
  parameter: Pick<IParameterModel, 'type' | 'isRequired' | 'isSoftRequired'>,
): boolean =>
  parameter.type.kind === TypeReferenceKind.constant &&
  parameter.type.isAutoFilled &&
  isParameterRequiredInSignature(parameter);

/**
 * Whether a parameter is a field of the method's params object: not positional, not a constant the
 * SDK fills in (F6, F19), and not a header the client sends on every request (OD-59). The one rule
 * the signature, the params type, the generated tests, the README example and the method binding
 * share.
 *
 * @param parameter - the parameter.
 * @returns whether the caller passes it inside the params object.
 */
export const isParamsField = (
  parameter: Pick<
    IParameterModel,
    'type' | 'isRequired' | 'isSoftRequired' | 'isPositional' | 'isClientManaged'
  >,
): boolean =>
  !parameter.isPositional && !isParameterFilledBySdk(parameter) && !parameter.isClientManaged;

/**
 * Whether a parameter is a positional argument of the method: positional, not a constant the SDK
 * fills in (F6, F19), and not a header the client sends (OD-59). The companion of `isParamsField`;
 * a parameter is one, the other, filled by the SDK, or sent by the client.
 *
 * @param parameter - the parameter.
 * @returns whether the caller passes it as its own argument.
 */
export const isPositionalArgument = (
  parameter: Pick<
    IParameterModel,
    'type' | 'isRequired' | 'isSoftRequired' | 'isPositional' | 'isClientManaged'
  >,
): boolean =>
  parameter.isPositional && !isParameterFilledBySdk(parameter) && !parameter.isClientManaged;

/**
 * Whether the method itself sends a header parameter: a value the caller passes, or a constant the
 * SDK fills in, which wins over the client's own header of that name. A header the client sends on
 * every request (OD-59) is left to the client.
 *
 * @param parameter - the parameter.
 * @returns `true` for a header parameter the method's request carries.
 */
export const isHeaderSentByMethod = (
  parameter: Pick<
    IParameterModel,
    'location' | 'type' | 'isRequired' | 'isSoftRequired' | 'isClientManaged'
  >,
): boolean =>
  parameter.location === ParameterLocation.header &&
  (isParameterFilledBySdk(parameter) || !parameter.isClientManaged);

/**
 * Whether the client sends a parameter itself on every request, so the method leaves it out: a
 * header parameter whose name, in any case, is a `client_settings.default_headers` key, a client
 * option's `send_in_header` (OD-59), or a header an auth scheme bound to a client option sends on
 * that endpoint (OD-59 follow-up, OM-9). It sets `IParameterModel.isClientManaged`.
 *
 * @param location - where the parameter travels; only a header can be sent by the client.
 * @param wireName - the parameter's wire name.
 * @param context - the validated config, and the headers the client sends through an auth scheme
 *   on each endpoint.
 * @param endpointKey - the key of the endpoint the parameter belongs to.
 * @returns whether the client sends a header of that name on that endpoint's requests.
 */
export const isClientManagedParameter = (
  location: ParameterLocation,
  wireName: string,
  {
    config,
    clientAuthHeaderNamesByEndpoint,
  }: Pick<ISdkModelBuildContext, 'config' | 'clientAuthHeaderNamesByEndpoint'>,
  endpointKey: string,
): boolean =>
  location === ParameterLocation.header &&
  [
    ...Object.keys(config.client_settings?.default_headers ?? {}),
    ...Object.values(config.client_settings?.opts ?? {}).flatMap(
      ({ send_in_header: header }) => header ?? [],
    ),
    ...(clientAuthHeaderNamesByEndpoint.get(endpointKey) ?? []),
  ].some((clientHeader) => clientHeader.toLowerCase() === wireName.toLowerCase());
