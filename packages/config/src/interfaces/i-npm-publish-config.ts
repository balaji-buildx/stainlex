/**
 * The object form of `targets.typescript.publish.npm` (F39): how the npm publish workflow
 * authenticates and the GitHub environment it runs in.
 */
export interface INpmPublishConfig {
  /**
   * `access-token` (an `NPM_TOKEN` secret) or `oidc` (npm trusted publishing). Absent means
   * `access-token`, the config reference's default (`targets/typescript.md`, retrieved 2026-10-28).
   */
  readonly auth_method?: 'access-token' | 'oidc';
  /** The GitHub environment the publish job runs in. */
  readonly release_environment?: string;
}
