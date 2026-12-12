import type { IMonitorDataModule } from '@stainlex/monitor';

// The types of a bundle's data module (F48, M16 appendix §B.1), which `monitor bundle` writes beside the runtime as
// `monitor-data.mjs` and every runtime entry imports statically as `./monitor-data.mjs`: one declaration per export of
// `IMonitorDataModule`, so the entries read typed data and decode nothing with `as`.

/** {@inheritDoc IMonitorDataModule.target} */
export declare const target: IMonitorDataModule['target'];

/** {@inheritDoc IMonitorDataModule.cliVersion} */
export declare const cliVersion: IMonitorDataModule['cliVersion'];

/** {@inheritDoc IMonitorDataModule.files} */
export declare const files: IMonitorDataModule['files'];

/** {@inheritDoc IMonitorDataModule.apiModel} */
export declare const apiModel: IMonitorDataModule['apiModel'];

/** {@inheritDoc IMonitorDataModule.createPrecompiledValidators} */
export declare const createPrecompiledValidators: IMonitorDataModule['createPrecompiledValidators'];

/** {@inheritDoc IMonitorDataModule.hasScripts} */
export declare const hasScripts: IMonitorDataModule['hasScripts'];
