import type { ICallEnvironment } from './i-call-environment';
import type { IJsonObject, JsonValue } from './i-json-value';
import type { IScenarioCall } from './i-scenario-call';
import type { SdkMethod } from './i-sdk-method';

/**
 * A call resolved against the client and ready to run. Unconfirmed name.
 */
export interface IPreparedCall {
  /** The resource that owns the method, bound as its `this`. */
  owner: object;
  /** The method. */
  method: SdkMethod;
  /**
   * The positional values, then the params object if the method takes one; a file argument is still
   * its `{ $file: … }` reference, opened afresh for each invocation.
   */
  leadingArguments: Array<JsonValue | undefined>;
  /** The mapped request options, the method's last argument. */
  requestOptions: IJsonObject;
  /** The scenario call, for its mode and the mode's numbers. */
  call: IScenarioCall;
  /** The SDK's `toFile` and the run's folder. */
  environment: ICallEnvironment;
}
