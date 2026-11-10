/**
 * What names a generated Go module: its root package, its module path and its `go` directive.
 */
export interface IGoModuleIdentity {
  /** The root package's name, `targets.go.package_name`. */
  packageName: string;
  /** The module path: `targets.go.options.go_module_path_override`, else `targets.go.module_path`. */
  modulePath: string;
  /** The `go` directive: `targets.go.options.go_language_version`, else `defaultGoLanguageVersion`. */
  goVersion: string;
}
