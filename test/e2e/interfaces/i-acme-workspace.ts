/** How the F37 suite writes an acme workspace: the spec, the config's variations and the output path. */
export interface IAcmeWorkspace {
  /** `00` for the acme spec as it is, `01` to `10` for `spec-variants/openapi-<variant>.yml`. */
  readonly specVariant: string;
  /** Whether the config also binds `get /internal/health` as a `health` resource. */
  readonly isBindingHealth: boolean;
  /** YAML flow-mapping entries added to `targets.typescript` after `package_name`, or `''`. */
  readonly typescriptKeys: string;
  /** `targets.typescript.output_path`, relative to `.stainless/workspace.json`. */
  readonly outputPath: string;
}
