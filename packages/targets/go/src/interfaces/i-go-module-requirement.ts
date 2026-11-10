/**
 * One module a generated SDK's `go.mod` requires.
 */
export interface IGoModuleRequirement {
  /** The module path, for example `github.com/tidwall/gjson`. */
  path: string;
  /** The exact version, for example `v1.18.0`. */
  version: string;
  /** Whether only another requirement imports it, so it is marked `// indirect`. */
  isIndirect: boolean;
}
