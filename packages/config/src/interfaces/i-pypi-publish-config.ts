/**
 * The object form of `targets.python.publish.pypi` (F39): how the PyPI publish workflow
 * authenticates and the GitHub environment it runs in.
 *
 * @remarks
 * `package_name` is not modelled: it is the deprecated spelling of `targets.python.project_name`
 * (`Python/PyPiPackageNameDeprecated`, F22), which the migration reads.
 */
export interface IPypiPublishConfig {
  /**
   * `api-token` (a `PYPI_TOKEN` secret) or `oidc` (PyPI trusted publishing). Absent means
   * `api-token`, the config reference's default (`targets/python.md`, the config reference).
   */
  readonly auth_method?: 'api-token' | 'oidc';
  /** The GitHub environment the publish job runs in. */
  readonly release_environment?: string;
}
