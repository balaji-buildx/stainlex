import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised by a target writer when the config it reads for its target is contradictory or unusable,
 * such as two keys that both set the Go module path to different values.
 *
 * @remarks
 * Every target throws this one class from `ITargetWriter.inspect`, with its own catalogued
 * `diagnosticCode` and the config key that locates the finding. Core catches it where it inspects
 * the targets and raises that code as a located Error, in `lint` and `build` alike, and does not
 * build the target, so no other finding of the run is lost to the throw (P6). It lives in writer-kit,
 * beside `UnwritableSdkModelException`, because a target package may not import
 * `@stainlex/diagnostics`.
 *
 * Exit `1`: the keys come from the user's config, so the user can act on it.
 */
export class TargetConfigurationException extends DomainException {
  readonly code = 'targetConfiguration';

  readonly exitCode = 1;

  /**
   * @param target - the target whose config is unusable, for example `go`.
   * @param diagnosticCode - the catalogued code it is reported as, for example `Go/ModulePathConflict`.
   * @param configKeyPath - the config key that locates the finding, for example `targets.go.module_path`.
   * @param message - what is wrong, naming every key and value involved.
   */
  constructor(
    readonly target: string,
    readonly diagnosticCode: string,
    readonly configKeyPath: string,
    message: string,
  ) {
    super(message);
  }
}
