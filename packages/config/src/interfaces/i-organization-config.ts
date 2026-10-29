/**
 * The `organization` section of `stainless.yml`: the M0 subset stainlex validates.
 *
 * @remarks
 * Keys keep the file's own snake_case spelling, because they mirror an external vocabulary
 * (naming conventions, "Config interfaces mirror Stainless keys").
 */
export interface IOrganizationConfig {
  /** The organisation's name. The one key every config must have (D21). */
  readonly name: string;
  /** The URL of the API's documentation. */
  readonly docs?: string;
  /** The contact address shown in generated READMEs. */
  readonly contact?: string;
}
