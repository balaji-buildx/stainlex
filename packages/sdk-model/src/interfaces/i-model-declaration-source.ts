import type { IModelConfig } from '@stainlex/config';
import type { IDiagnosticLocation } from '@stainlex/diagnostics';

/**
 * One model declaration as written, before its schema is resolved: a `resources.<r>.models` entry
 * or an `x-stainless-model` extension.
 */
export interface IModelDeclarationSource {
  /** The snake_case name of the declaring resource, for example `accounts` or `$shared`. */
  resourceName: string;
  /** The snake_case model name, for example `account`. */
  configName: string;
  /** The entry in object form: a string entry is read as its `openapi_uri`. */
  modelConfig: IModelConfig;
  /** Where the declaration is written, which its findings are located at. */
  location: IDiagnosticLocation;
}
