import type { SdkArgument } from './i-sdk-argument';
import type { ISdkRequestOptions } from './i-sdk-request-options';

/**
 * A method of a generated SDK resource, called on its owning resource with the mapped arguments, file
 * arguments opened.
 * What it returns is the SDK's own value, which the driver only awaits and serialises, so it is left
 * unknown. Unconfirmed name.
 */
export type SdkMethod = (
  this: object,
  ...args: Array<SdkArgument | ISdkRequestOptions | undefined>
) => unknown;
