import type { IResourceClassNames } from './i-resource-class-names.js';

/**
 * What differs between a client's raw-response wrapper and its streamed-response wrapper.
 */
export interface IClientWrapperKind {
  /** The client property that returns the wrapper: `with_raw_response` or `with_streaming_response`. */
  propertyName: string;
  /** The suffix of the wrapper's class name, after the client's: `WithRawResponse` or `WithStreamedResponse`. */
  classNameSuffix: string;
  /** Which of the resource's class names the sync wrapper's properties build. */
  syncResourceClassKey: keyof IResourceClassNames;
  /** Which of the resource's class names the async wrapper's properties build. */
  asyncResourceClassKey: keyof IResourceClassNames;
}
