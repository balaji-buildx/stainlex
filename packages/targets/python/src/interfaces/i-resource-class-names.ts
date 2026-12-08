/**
 * The six classes a resource module declares, in the order the module declares them and
 * `resources/__init__.py` lists them (`O resources/agency.py:23,77,131,140,149,158@b90fe1f`,
 * `I resources/__init__.py:3-10@12b6674`).
 */
export interface IResourceClassNames {
  /** The sync class: `CardsResource`. */
  sync: string;
  /** The async twin: `AsyncCardsResource`. */
  async: string;
  /** The sync class's `with_raw_response` wrapper: `CardsResourceWithRawResponse`. */
  rawResponse: string;
  /** The async twin's `with_raw_response` wrapper: `AsyncCardsResourceWithRawResponse`. */
  asyncRawResponse: string;
  /** The sync class's `with_streaming_response` wrapper: `CardsResourceWithStreamingResponse`. */
  streamingResponse: string;
  /** The async twin's `with_streaming_response` wrapper: `AsyncCardsResourceWithStreamingResponse`. */
  asyncStreamingResponse: string;
}
