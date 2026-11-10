import type { ITargetPackageModel } from './i-target-package-model.js';

/**
 * The Go target's package and options, from `targets.go` (F23).
 *
 * @remarks
 * Every option is filled only from the config: a key the config leaves out is absent, never given
 * a default. The defaults that tasks 307 and 311 settle are the Go writer's to apply once they are
 * settled; this model never invents a Stainless default. `packageName` is
 * `targets.go.package_name`, and `target` is `go`.
 */
export interface IGoTargetModel extends ITargetPackageModel {
  /**
   * The module path: `targets.go.module_path`, which the Go docs show and the config reference does
   * not define (UNCONFIRMED).
   */
  modulePath?: string;
  /** The module path override: `options.go_module_path_override`. */
  goModulePathOverride?: string;
  /** The name of the options package: `options.option_package_name`. */
  optionPackageName?: string;
  /** The client struct name, whose constructor is `New<Name>`: `options.client_name`. */
  clientName?: string;
  /** The Go version the `go` directive names: `options.go_language_version`. */
  goLanguageVersion?: string;
  /** The generator's code style: `options.code_style`. Its meaning is UNCONFIRMED. */
  codeStyle?: 'v2' | 'v2_migration' | 'v1' | null;
  /** Whether the V2 generator is on, a flag or a string: `options.enable_v2`. */
  enableV2?: boolean | string;
  /** Whether nested union properties get getters: `options.union_property_getters`. */
  unionPropertyGetters?: boolean;
  /** Whether union names drop the `Union` suffix and `Of` prefix: `options.subtle_union_naming`. */
  subtleUnionNaming?: boolean;
  /** Whether the `Param` suffix is dropped (V2 only): `options.remove_params_suffix`. */
  removeParamsSuffix?: boolean;
  /** Whether path parameters are URI-encoded: `options.path_param_encoding`. */
  pathParamEncoding?: boolean;
  /** Whether HTML in JSON is escaped: `options.escape_html_in_json`. */
  escapeHtmlInJson?: boolean;
  /** Whether nullable items in maps and arrays are pointers: `options.nullable_map_items`. */
  nullableMapItems?: boolean;
  /** Whether the `Options` field of clients is public: `options.back_compat_options_field_name`. */
  backCompatOptionsFieldName?: boolean;
}
