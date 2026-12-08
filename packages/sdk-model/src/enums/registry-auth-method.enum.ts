/**
 * How a publish workflow authenticates to its registry (F39): `publish.<registry>.auth_method`.
 *
 * @remarks
 * npm spells the token method `access-token` and PyPI `api-token`; both are a secret the workflow
 * passes to the publish script, so the model holds them as one value.
 */
export enum RegistryAuthMethod {
  /** Trusted publishing: the job requests `id-token: write` and passes no secret. */
  oidc = 'oidc',
  /** A registry token from a repository secret, such as `NPM_TOKEN`. */
  token = 'token',
}
