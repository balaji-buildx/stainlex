/**
 * The `settings.python` section of `stainless.yml`: the settings only the Python SDK reads (F22).
 */
export interface IPythonSettingsConfig {
  /** The licence classifier written into the PyPI metadata. */
  readonly license_classifier?: string;
}
