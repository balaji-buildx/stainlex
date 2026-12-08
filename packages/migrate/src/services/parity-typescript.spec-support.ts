import { cpSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IScratchFile } from '@stainlex/surface';
import { ToolchainKind } from '@stainlex/writer-kit';

import type { IParityTestToolchain } from '../interfaces/i-parity-test-toolchain.js';
import type { IParityWriterCheck } from '../interfaces/i-parity-writer-check.js';

/** stainlex's own installed packages, which hold jest 29.7.0 and ts-jest. */
const stainlexModules = fileURLToPath(new URL('../../../../node_modules', import.meta.url));

/**
 * A writer check shaped as the TypeScript writer's: `tsc --noEmit -p tsconfig.json` with a
 * check-only `tsconfig.json`, outside the SDK, that maps the package's name to the SDK's source.
 * Without it the scratch copy has no tsconfig and `tsc` fails.
 */
export const scriptedWriterCheck: IParityWriterCheck = {
  checkCommands: [
    {
      command: 'typescript/bin/tsc',
      toolchain: ToolchainKind.nodePackage,
      args: ['--noEmit', '-p', 'tsconfig.json'],
    },
  ],
  buildConfigFiles: (sdkPath): readonly IScratchFile[] => [
    {
      path: 'tsconfig.json',
      bytes: Buffer.from(
        JSON.stringify({
          compilerOptions: {
            strict: true,
            noEmit: true,
            target: 'es2022',
            lib: ['es2022', 'dom'],
            module: 'commonjs',
            moduleResolution: 'node10',
            types: [],
            baseUrl: sdkPath,
            paths: { sdk: ['src/index.ts'] },
          },
          include: [join(sdkPath, 'src'), join(sdkPath, 'tests')],
        }),
        'utf8',
      ),
    },
  ],
};

/**
 * A scripted SDK's jest config: ts-jest transpiling only, the package's name mapped to its source,
 * as a Stainless-generated SDK's `jest.config.ts` maps it (hypeman-ts 22f83f9d `jest.config.ts:10-12`).
 */
export const scriptedJestConfig = `module.exports = {
  testEnvironment: 'node',
  transform: { '^.+\\\\.ts$': ['ts-jest', { diagnostics: false, tsconfig: { module: 'commonjs', target: 'es2022', isolatedModules: true } }] },
  moduleNameMapper: { '^sdk$': '<rootDir>/src/index.ts' },
};
`;

/**
 * Stands in for the harness's offline install of a baseline's test toolchain: copies the tree into a
 * new scratch directory and links stainlex's own `node_modules` beside it (a junction on Windows), so
 * `node_modules/jest/bin/jest.js` runs the installed jest 29.7.0. Nothing is installed.
 */
export class LinkedTestToolchain implements IParityTestToolchain {
  /** Every tree it was asked to install, in order. */
  readonly installedTrees: string[] = [];

  installTree(treeDirectory: string): Promise<string> {
    this.installedTrees.push(treeDirectory);
    const runDirectory = mkdtempSync(join(tmpdir(), 'stainlex-parity-jest-'));
    cpSync(treeDirectory, runDirectory, {
      recursive: true,
      filter: (source) => basename(source) !== 'node_modules',
    });
    symlinkSync(stainlexModules, join(runDirectory, 'node_modules'), 'junction');
    return Promise.resolve(runDirectory);
  }
}
