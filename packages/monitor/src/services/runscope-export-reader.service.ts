import { readFileSync } from 'node:fs';

import type { ErrorObject } from 'ajv';

import { ImportFileInvalidException } from '../exceptions/import-file-invalid.exception.js';
import type { IRunscopeExportFile } from '../interfaces/i-runscope-export-file.js';
import type { IRunscopeImportSource } from '../interfaces/i-runscope-import-source.js';
import type { IRunscopeUnknownField } from '../interfaces/i-runscope-unknown-field.js';
import {
  validateRunscopeExportFile,
  validateStrictRunscopeEnvironment,
  validateStrictRunscopeTestExport,
  validateStrictRunscopeTestExportList,
} from '../schemas/runscope-test-export.schema.js';

/** What a file may hold, for a refusal's message. */
const acceptedShapes =
  'a test export, an array of test exports, or an environment with `initial_variables`';

/**
 * @param key - an object key.
 * @returns it escaped as an RFC 6901 reference token.
 */
const escapeToken = (key: string): string => key.replace(/~/g, '~0').replace(/\//g, '~1');

/**
 * Reads Runscope export files into one import source (F48 task 950, appendix F.1 step 1).
 *
 * @remarks
 * A file is a test export, an array of test exports (a bucket), or an environment object. Bucket and environment
 * exports are UNCONFIRMED (raw 10 section 1.4), so the reader accepts those shapes and refuses anything else with
 * `Monitor/ImportFileInvalid`. Keys the interfaces do not list stay on the parsed records and are reported by JSON
 * Pointer, never dropped.
 */
export class RunscopeExportReaderService {
  /**
   * Reads every file, in order.
   *
   * @param paths - the export files.
   * @returns the tests and environments of all files, and the unknown fields of each.
   * @throws ImportFileInvalidException - for the first file that cannot be read, is not JSON, or is not a Runscope
   *   shape; nothing is returned for the others.
   */
  read(paths: readonly string[]): IRunscopeImportSource {
    const source: IRunscopeImportSource = { tests: [], environments: [], unknownFields: [] };
    for (const path of paths) {
      const file = this.parseFile(path);
      if (Array.isArray(file)) {
        source.tests.push(...file);
      } else if ('steps' in file) {
        source.tests.push(file);
      } else {
        source.environments.push(file);
      }
      source.unknownFields.push(...this.findUnknownFields(path, file));
    }
    return source;
  }

  /**
   * Parses a file and narrows it, once, to a Runscope shape.
   *
   * @param path - one export file.
   * @returns its content.
   */
  private parseFile(path: string): IRunscopeExportFile {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, 'utf8'));
    } catch (error) {
      throw new ImportFileInvalidException(
        path,
        '',
        error instanceof Error ? error.message : 'it cannot be read',
      );
    }
    if (!validateRunscopeExportFile(parsed)) {
      throw this.toRefusal(path, validateRunscopeExportFile.errors ?? []);
    }
    return parsed;
  }

  /**
   * @param path - the file.
   * @param errors - why it matched no shape.
   * @returns the refusal, naming the deepest place a shape failed, or the accepted shapes when none got that far.
   */
  private toRefusal(path: string, errors: readonly ErrorObject[]): ImportFileInvalidException {
    const deepest = errors.reduce<ErrorObject | undefined>(
      (best, error) =>
        error.instancePath.length > (best?.instancePath.length ?? 0) ? error : best,
      undefined,
    );
    if (deepest === undefined) {
      return new ImportFileInvalidException(path, '', `expected ${acceptedShapes}`);
    }
    return new ImportFileInvalidException(
      path,
      deepest.instancePath,
      deepest.message ?? 'is invalid',
    );
  }

  /**
   * Finds the keys the interfaces do not list in one validated export, by JSON Pointer.
   *
   * @remarks
   * Public so a bucket pull reports unknown keys the same way a file read does.
   *
   * @param path - the file, or the API route a pull read the content from.
   * @param file - its validated content.
   * @returns each key the interfaces do not list, by JSON Pointer.
   */
  findUnknownFields(path: string, file: IRunscopeExportFile): IRunscopeUnknownField[] {
    let validate = validateStrictRunscopeEnvironment;
    if (Array.isArray(file)) {
      validate = validateStrictRunscopeTestExportList;
    } else if ('steps' in file) {
      validate = validateStrictRunscopeTestExport;
    }
    validate(file);
    return (validate.errors ?? []).flatMap((error) =>
      error.keyword === 'additionalProperties' &&
      typeof error.params.additionalProperty === 'string'
        ? [
            {
              source: path,
              pointer: `${error.instancePath}/${escapeToken(error.params.additionalProperty)}`,
            },
          ]
        : [],
    );
  }
}
