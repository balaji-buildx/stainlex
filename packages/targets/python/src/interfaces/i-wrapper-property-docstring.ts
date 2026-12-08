/**
 * The fixed docstring of a resource's `with_raw_response` or `with_streaming_response` property
 * (task 432-M): its text, then a line pointing at an anchor of the repository's README.
 */
export interface IWrapperPropertyDocstring {
  /** The lines that say what the property does, as the pinned SDKs write them. */
  summaryLines: readonly string[];
  /** The README anchor the closing line links to, without its `#`. */
  readmeAnchor: string;
}
