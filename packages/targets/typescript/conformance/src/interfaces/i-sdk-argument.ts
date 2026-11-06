import type { ReadStream } from 'node:fs';

import type { JsonValue } from './i-json-value';

/**
 * A value the driver passes to an SDK method: JSON, with each file argument replaced by its native
 * input, a `ReadStream` or what `toFile` returned. Unconfirmed name.
 */
export type SdkArgument =
  JsonValue | ReadStream | Blob | readonly SdkArgument[] | ISdkArgumentObject;

/**
 * An object of {@link SdkArgument} values, such as a params object holding a file. Unconfirmed name.
 */
export interface ISdkArgumentObject {
  readonly [key: string]: SdkArgument;
}
