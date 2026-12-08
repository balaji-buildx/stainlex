/**
 * The `targets.python.options` section of `stainless.yml` (F22). Every key is optional and none
 * has a default applied when read.
 */
export interface IPythonOptionsConfig {
  /** `true` builds the package with uv rather than Rye. */
  readonly use_uv?: boolean;
  /** `true` generates the eager iterable type that Pydantic validates up front. */
  readonly use_eager_iterables?: boolean;
  /** The supported Python versions, written as the `requires-python` specifier. */
  readonly python_version_range?: string;
  /** The name of the WebSocket extra. */
  readonly websockets_extra_name?: string;
  /** The name of the Standard Webhooks extra. */
  readonly standardwebhooks_extra_name?: string;
}
