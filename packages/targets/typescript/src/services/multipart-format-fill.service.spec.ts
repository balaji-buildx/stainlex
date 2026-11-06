import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { UploadsSlot } from '../enums/uploads-slot.enum.js';
import { ClientBaseTemplateService } from './client-base-template.service.js';
import { MultipartFormatFillService } from './multipart-format-fill.service.js';
import { RuntimeFilesService } from './runtime-files.service.js';
import { compileStrictly } from './typescript-compile.spec-support.js';

/** The runtime tree, `runtime/src/`. */
const runtimeSourceDirectory = fileURLToPath(new URL('../../runtime/src/', import.meta.url));
const uploadsPath = 'src/internal/uploads.ts';
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-uploads-'));
/** Two strict compiles of the runtime tree take several seconds. */
const compileTimeoutMs = 60_000;

const clientBaseTemplateService = new ClientBaseTemplateService([], new RuntimeFilesService());
const service = new MultipartFormatFillService(clientBaseTemplateService);
/** The model is not read until task 67's multipart settings are wired. */
const model = {} as ISdkModel;

/** Reads the whole runtime tree as `src/` files, the template and client stand-in included. */
function readRuntimeTree(): IOutputFile[] {
  return readdirSync(runtimeSourceDirectory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.endsWith('.spec.ts'))
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      const relativePath = relative(runtimeSourceDirectory, path).split(sep).join('/');
      return { path: `src/${relativePath}`, content: readFileSync(path, 'utf8') };
    });
}

/** The template's text, as written. */
function readTemplate(): string {
  return readFileSync(join(runtimeSourceDirectory, 'internal/uploads.ts'), 'utf8');
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe('the uploads template, runtime/src/internal/uploads.ts', () => {
  it('every UploadsSlot has one marker, with the stand-in brackets', () => {
    const template = readTemplate();

    expect(template.match(/@stainlex-slot /g)).toHaveLength(Object.values(UploadsSlot).length);
    expect(template).toContain("/* @stainlex-slot multipartArrayFormat */ 'brackets'");
  });

  it(
    'the uploads template type-checks with its stand-in, and with every array format filled',
    () => {
      const formats = ['brackets', 'repeat', 'indices', 'comma'];
      const filledCopies = formats.map((format) => ({
        path: `src/internal/uploads-${format}.ts`,
        content: clientBaseTemplateService.fillTemplate(
          readTemplate(),
          Object.values(UploadsSlot),
          [{ slot: UploadsSlot.multipartArrayFormat, code: `'${format}'` }],
        ),
      }));

      expect(compileStrictly([...readRuntimeTree(), ...filledCopies], temporaryDirectory)).toEqual({
        status: 0,
        output: '',
      });
    },
    compileTimeoutMs,
  );
});

describe('MultipartFormatFillService', () => {
  it('the default fill is brackets, and leaves the template less its marker', () => {
    const [file] = service.fillUploadsTemplate(model, [
      { path: uploadsPath, content: readTemplate() },
    ]);

    expect(service.listSlotFills(model)).toEqual([
      { slot: UploadsSlot.multipartArrayFormat, code: "'brackets'" },
    ]);
    expect(file?.content).toBe(
      readTemplate().replace('/* @stainlex-slot multipartArrayFormat */ ', ''),
    );
  });

  it('fills only src/internal/uploads.ts', () => {
    const other = { path: 'src/internal/utils/query.ts', content: '/* @stainlex-slot x */ 1' };

    expect(service.fillUploadsTemplate(model, [other])).toEqual([other]);
  });
});
