import { tsconfigFileName } from './tsconfig-file-name.constant.js';

/** Where the README is written in the SDK, and the file name its block check reports lines in. */
export const readmeFilePath = 'README.md';

/**
 * The directory, inside a target's check-only config directory, that holds one compile unit per
 * README block (`readme/<n>.ts`). Never inside the SDK, which ships without them (OD-61).
 */
export const readmeUnitDirectory = 'readme';

/** The check-only tsconfig that type-checks the README units against the SDK (Gate TS-6). */
export const readmeCheckTsconfigFileName = 'tsconfig.readme.json';

/**
 * `tsconfig.readme.json`, beside the check tsconfig in the check-only directory: it type-checks the
 * README units against the SDK (Gate TS-6, OD-61).
 *
 * @remarks
 * It extends the check tsconfig, so the units see the SDK exactly as its lint step does, and
 * overrides only `module`: README snippets use top-level `await`, which tsc refuses under the SDK's
 * `commonjs` (TS1378) and allows from `es2022`. The SDK's own config is unchanged. Both paths are
 * relative to this file, which sits in the check-only directory.
 */
export const readmeCheckTsconfig = {
  extends: `./${tsconfigFileName}`,
  compilerOptions: { module: 'es2022' },
  include: [`${readmeUnitDirectory}/*.ts`],
};
