import type {
  IReadmeExampleRequestConfig,
  IReadmeExampleSlotConfig,
} from './i-readme-example-request-config.js';

/**
 * The `readme.example_requests` section of `stainless.yml` (F34).
 *
 * @remarks
 * `default` is the slot the other slots inherit from. The Python-only `raw_streaming_response` is
 * read from `python`; the other per-language overrides are reported as not yet honoured.
 */
export interface IReadmeExampleRequestsConfig {
  /** The request the usage example is rendered from, and the base every other slot inherits. */
  readonly default?: IReadmeExampleRequestConfig;
  /** The first and most important example. */
  readonly headline?: IReadmeExampleSlotConfig;
  /** The pagination example. */
  readonly pagination?: IReadmeExampleSlotConfig;
  /** The error-handling example. */
  readonly errors?: IReadmeExampleSlotConfig;
  /** The retries example. */
  readonly retries?: IReadmeExampleSlotConfig;
  /** The nested-object params example. */
  readonly nested_params?: IReadmeExampleSlotConfig;
  /** The custom HTTP agent example. */
  readonly http_agent?: IReadmeExampleSlotConfig;
  /** The raw-response example. */
  readonly raw_response?: IReadmeExampleSlotConfig;
  /** The timeouts example. */
  readonly timeouts?: IReadmeExampleSlotConfig;
  /** The default-headers example. */
  readonly default_headers?: IReadmeExampleSlotConfig;
  /** The streaming example. */
  readonly streaming?: IReadmeExampleSlotConfig;
  /** The file-upload example. */
  readonly file_uploads?: IReadmeExampleSlotConfig;
  /** The Python overrides; only `raw_streaming_response` is read. */
  readonly python?: IReadmePythonExampleRequestsConfig;
}

/**
 * The `readme.example_requests.python` section: the Python-only raw streaming example (F22).
 */
export interface IReadmePythonExampleRequestsConfig {
  /** The raw streaming response example, written over `default`'s keys like any other slot. */
  readonly raw_streaming_response?: IReadmeExampleSlotConfig;
}
