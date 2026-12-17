import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { IApiModelLoader, IHttpRequester, ITimer } from '@stainlex/monitor';
import type { IProcessRunner, IToolchain } from '@stainlex/writer-kit';

import type { IPostmanConverterSetupEnvironment } from './i-postman-converter-setup-environment.js';

/**
 * Everything `createPostmanModule` is built from (F49, design §2.4): the ports bound to their adapters and the
 * shared services core passes in.
 *
 * @remarks
 * Core's `postman.wiring.ts` binds every part and reuses the one `NodeHttpRequester` the monitor builds; a spec
 * replaces any of them through `ICoreOptions.postmanPartOverrides`. The converter part joins with `postman generate` (task 1408).
 */
export interface IPostmanModuleParts {
  /** Makes every exchange with the Postman API. */
  httpRequester: IHttpRequester;
  /** The only way to wait, before a rate-limit retry. */
  timer: ITimer;
  /** Collects and formats the `Postman/*` diagnostics. */
  diagnosticsModule: IDiagnosticsModule;
  /** Loads the SDK model and the raw spec the collection is built from. */
  loadApiModel: IApiModelLoader;
  /** Runs `npm ci` for `postman setup`; core binds its one `ChildProcessService`. */
  processRunner: IProcessRunner;
  /** Resolves stainlex's Node and npm's CLI script (`STAINLEX_TOOLCHAIN_NPM`) for `postman setup`. */
  toolchain: IToolchain;
  /** The converter directory and the registry, as core's `EnvService` resolves them. */
  converterSetupEnvironment: IPostmanConverterSetupEnvironment;
}
