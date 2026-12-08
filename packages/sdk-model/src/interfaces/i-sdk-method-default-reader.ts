import type { IMethodModel } from './i-method-model.js';

/**
 * How the SDK-model diff reads one method's own timeout or retry default.
 */
export interface ISdkMethodDefaultReader {
  /** The model field it reads, for example `timeoutMs`. */
  field: string;
  /** The key under the method's `default_request_options` the value comes from. */
  optionKey: string;
  /** Reads the value from a method model; `null` when the method sets none. */
  read: (method: IMethodModel) => number | null;
}
