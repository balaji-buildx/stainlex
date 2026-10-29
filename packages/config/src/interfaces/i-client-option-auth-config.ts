/**
 * The `client_settings.opts.<name>.auth` block: which security scheme an option supplies (F11).
 *
 * @remarks
 * `role` is not modelled yet; it stays in the runtime object and is reported as not yet honoured.
 */
export interface IClientOptionAuthConfig {
  /** The name of a scheme in the spec's `components.securitySchemes`. Required in this form. */
  readonly security_scheme: string;
}
