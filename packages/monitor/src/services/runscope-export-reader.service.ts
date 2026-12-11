import { readFileSync } from 'node:fs';

import type { ValidateFunction } from 'ajv';

import { ImportFileInvalidException } from '../exceptions/import-file-invalid.exception.js';
import type { IRunscopeImportSource } from '../interfaces/i-runscope-import-source.js';
import type { IRunscopeSchemaNode } from '../interfaces/i-runscope-schema-node.js';
import type { IRunscopeUnknownField } from '../interfaces/i-runscope-unknown-field.js';
import {
  runscopeEnvironmentSchema,
  runscopeTestExportSchema,
  validateRunscopeEnvironment,
  validateRunscopeTestExport,
} from '../schemas/runscope-test-export.schema.js';

/** What a file may hold, for a refusal's message. */
const acceptedShapes =
  'a test export, an array of test exports, or an environment with `initial_variables`';

/**
 * @param value - parsed JSON.
 * @returns whether it is a JSON object (not an array, not `null`).
 */
const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param segment - an object key or an array index.
 * @returns it escaped as an RFC 6901 reference token.
 */
const escapeToken = (segment: string): string => segment.replace(/~/g, '~0').replace(/\//g, '~1');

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
      this.readFile(path, source);
    }
    return source;
  }

  /**
   * @param path - one export file.
   * @param source - the source to add its records and unknown fields to.
   */
  private readFile(path: string, source: IRunscopeImportSource): void {
    const document = this.parseFile(path);
    if (Array.isArray(document)) {
      document.forEach((entry, index) => {
        const pointer = `/${String(index)}`;
        source.tests.push(this.requireRecord(path, pointer, entry, validateRunscopeTestExport));
        this.collectUnknown(
          { source: path, pointer },
          entry,
          runscopeTestExportSchema,
          source.unknownFields,
        );
      });
    } else if (isJsonObject(document) && 'steps' in document) {
      source.tests.push(this.requireRecord(path, '', document, validateRunscopeTestExport));
      this.collectUnknown(
        { source: path, pointer: '' },
        document,
        runscopeTestExportSchema,
        source.unknownFields,
      );
    } else if (isJsonObject(document) && 'initial_variables' in document) {
      source.environments.push(this.requireRecord(path, '', document, validateRunscopeEnvironment));
      this.collectUnknown(
        { source: path, pointer: '' },
        document,
        runscopeEnvironmentSchema,
        source.unknownFields,
      );
    } else {
      throw new ImportFileInvalidException(path, '', `expected ${acceptedShapes}`);
    }
  }

  /**
   * @param path - the file.
   * @returns its parsed JSON.
   */
  private parseFile(path: string): unknown {
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'it cannot be read';
      throw new ImportFileInvalidException(path, '', reason);
    }
  }

  /**
   * @param path - the file.
   * @param pointer - where `value` sits in the file.
   * @param value - a parsed record.
   * @param validate - the narrowing function of the record's interface.
   * @returns the record, narrowed.
   */
  private requireRecord<TRecord>(
    path: string,
    pointer: string,
    value: unknown,
    validate: ValidateFunction<TRecord>,
  ): TRecord {
    if (validate(value)) {
      return value;
    }
    const [firstError] = validate.errors ?? [];
    throw new ImportFileInvalidException(
      path,
      `${pointer}${firstError?.instancePath ?? ''}`,
      firstError?.message ?? `expected ${acceptedShapes}`,
    );
  }

  /**
   * Appends to `unknownFields` each key of `value` that `schema` does not list.
   *
   * @param location - the file, and where `value` sits in it.
   * @param value - a record that already passed validation.
   * @param schema - the schema its type came from.
   * @param unknownFields - receives the unknown fields.
   */
  private collectUnknown(
    location: IRunscopeUnknownField,
    value: unknown,
    schema: IRunscopeSchemaNode,
    unknownFields: IRunscopeUnknownField[],
  ): void {
    const { source, pointer } = location;
    if (Array.isArray(value) && schema.items !== undefined) {
      const { items } = schema;
      value.forEach((item, index) =>
        this.collectUnknown(
          { source, pointer: `${pointer}/${String(index)}` },
          item,
          items,
          unknownFields,
        ),
      );
    } else if (isJsonObject(value) && schema.properties !== undefined) {
      this.collectUnknownKeys(location, value, schema.properties, unknownFields);
    }
  }

  /**
   * @param location - the file, and where `record` sits in it.
   * @param record - a JSON object that already passed validation.
   * @param properties - the keys its schema lists.
   * @param unknownFields - receives each key not listed; the listed ones are walked in turn.
   */
  private collectUnknownKeys(
    location: IRunscopeUnknownField,
    record: Record<string, unknown>,
    properties: Record<string, IRunscopeSchemaNode>,
    unknownFields: IRunscopeUnknownField[],
  ): void {
    for (const [key, child] of Object.entries(record)) {
      const childLocation = {
        source: location.source,
        pointer: `${location.pointer}/${escapeToken(key)}`,
      };
      const knownSchema = Object.hasOwn(properties, key) ? properties[key] : undefined;
      if (knownSchema === undefined) {
        unknownFields.push(childLocation);
      } else {
        this.collectUnknown(childLocation, child, knownSchema, unknownFields);
      }
    }
  }
}
