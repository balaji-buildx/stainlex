import type { JsonValue } from './i-json-value';

/**
 * A method of a generated SDK resource, called on its owning resource with the mapped arguments.
 * What it returns is the SDK's own value, which the driver only awaits and serialises, so it is left
 * unknown. Unconfirmed name.
 */
export type SdkMethod = (this: object, ...args: Array<JsonValue | undefined>) => unknown;
