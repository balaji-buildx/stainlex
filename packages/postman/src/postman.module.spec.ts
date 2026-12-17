import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { NodeFileSystem } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import {
  postmanConverterPackageName,
  postmanConverterVersion,
} from './constants/postman-converter-setup.constant.js';
import type { IPostmanModuleParts } from './interfaces/i-postman-module-parts.js';
import { createPostmanModule } from './postman.module.js';

/** The part of a `package.json` the specs read. */
interface IManifestDependencies {
  dependencies: Record<string, string>;
}

/** One package entry of an npm lockfile. */
interface ILockPackage {
  integrity: string;
  version: string;
}

/** The part of a v3 `package-lock.json` the specs read. */
interface IConverterLock {
  packages: Record<string, ILockPackage>;
}

/** Reads and parses a JSON file relative to the package root. */
function readJson<T>(relativePath: string): T {
  const text = readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), 'utf8');
  return JSON.parse(text) as T;
}

describe('createPostmanModule (F49, task 1401)', () => {
  it('builds a module that sets the converter up', () => {
    const parts: IPostmanModuleParts = {
      httpRequester: { send: () => Promise.reject(new Error('unused')) },
      timer: { wait: () => Promise.resolve() },
      diagnosticsModule: createDiagnosticsModule(),
      loadApiModel: {
        load: () => Promise.resolve({ apiModel: null, diagnostics: [], enabledTargets: [] }),
      },
      converter: { convert: () => Promise.reject(new Error('unused')) },
      fileSystem: new NodeFileSystem(),
      processRunner: { run: () => Promise.reject(new Error('unused')) },
      toolchain: { resolve: () => 'unused' },
      converterSetupEnvironment: { converterDirectory: 'unused', npmRegistry: null },
    };

    expect(typeof createPostmanModule(parts).setUpConverter).toBe('function');
  });

  it('does not depend on openapi-to-postmanv2', () => {
    const { dependencies } = readJson<IManifestDependencies>('package.json');

    expect(Object.keys(dependencies)).not.toContain('openapi-to-postmanv2');
    expect(dependencies['ajv-draft-04']).toBe('1.0.0');
  });

  it('pins openapi-to-postmanv2 to exactly 6.4.6', () => {
    const converter = readJson<IManifestDependencies>('converter/package.json');
    const lock = readJson<IConverterLock>('converter/package-lock.json');

    expect(converter.dependencies).toEqual({ 'openapi-to-postmanv2': '6.4.6' });
    expect(converter.dependencies).toEqual({
      [postmanConverterPackageName]: postmanConverterVersion,
    });
    expect(lock.packages['node_modules/openapi-to-postmanv2']?.version).toBe('6.4.6');
    expect(lock.packages['node_modules/openapi-to-postmanv2']?.integrity).toMatch(/^sha512-/);
  });
});
