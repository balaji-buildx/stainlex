import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * What every file of one Go SDK is written from: the model and the values resolved from it once.
 */
export interface IGoSdkContext {
  /** The SDK model. */
  model: ISdkModel;
  /** The Go module path, from `targets.go.options.go_module_path_override` or `module_path`. */
  modulePath: string;
  /** The root package's name, `targets.go.package_name`. */
  packageName: string;
  /** The header a generated (bannered) file starts with: `settings.file_header`, then the generated line. */
  header: string;
}
