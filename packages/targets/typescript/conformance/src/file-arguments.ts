import { createReadStream, readFileSync } from 'node:fs';

import type { IDriverFileArgument, IFileReference } from './interfaces/i-driver-file-argument';
import type { IJsonObject, JsonValue } from './interfaces/i-json-value';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { ISdkArgumentObject, SdkArgument } from './interfaces/i-sdk-argument';
import type { ISdkFileOptions } from './interfaces/i-sdk-file-options';
import type { SdkToFile } from './interfaces/i-sdk-module';

/**
 * Narrows a value to a file argument the harness wrote, `{ $file: { path, name, type, source } }`.
 *
 * @param value - an argument value, or a value nested in one.
 * @returns whether it is a JSON object with a `$file` object.
 */
function isFileReference(value: JsonValue | undefined): value is IJsonObject & IFileReference {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const file: unknown = Reflect.get(value, '$file');
  return typeof file === 'object' && file !== null && !Array.isArray(file);
}

/**
 * Reads a file as an async iterable of bytes that is not a `ReadStream`, so `toFile` takes its
 * generic async-iterable branch rather than its file-stream one.
 *
 * @param path - the file.
 * @yields the file's chunks, in order.
 */
async function* readChunks(path: string): AsyncGenerator<Uint8Array> {
  for await (const chunk of createReadStream(path)) {
    if (chunk instanceof Uint8Array) {
      yield chunk;
    }
  }
}

/**
 * Opens one file argument as the SDK's native input.
 *
 * @param file - the file argument.
 * @param toFile - the SDK's `toFile`; `checkFileArguments` has refused a `bytes` or `stream` argument
 *   when the SDK exports none.
 * @returns `fs.createReadStream(path)` for `path`; `await toFile(readFileSync(path), name, { type })`
 *   for `bytes`; `await toFile(<async iterable of the file>, name, { type })` for `stream`.
 */
async function openFileArgument(
  file: IDriverFileArgument,
  toFile: SdkToFile | undefined,
): Promise<SdkArgument> {
  if (file.source === 'path' || toFile === undefined) {
    return createReadStream(file.path);
  }
  const options: ISdkFileOptions = file.type === undefined ? {} : { type: file.type };
  const content = file.source === 'bytes' ? readFileSync(file.path) : readChunks(file.path);

  return toFile(content, file.name, options);
}

/**
 * Copies a JSON value, opening every file argument in it.
 *
 * @param value - the value.
 * @param toFile - the SDK's `toFile`.
 * @returns a fresh copy, so an SDK that changes what it is given cannot leak that change into another
 *   invocation.
 */
async function openValue(value: JsonValue, toFile: SdkToFile | undefined): Promise<SdkArgument> {
  if (isFileReference(value)) {
    return openFileArgument(value.$file, toFile);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (Array.isArray(value)) {
    return Promise.all(value.map((item: JsonValue) => openValue(item, toFile)));
  }
  const entries = await Promise.all(
    Object.entries(value).map(async ([key, item]) => [key, await openValue(item, toFile)] as const),
  );
  const opened: ISdkArgumentObject = Object.fromEntries(entries);

  return opened;
}

/**
 * Builds one invocation's leading arguments: a fresh copy of each, with every file argument opened.
 *
 * @param leadingArguments - the prepared call's leading arguments, as JSON.
 * @param toFile - the SDK's `toFile`.
 * @returns the arguments to pass the method.
 */
export function openLeadingArguments(
  leadingArguments: ReadonlyArray<JsonValue | undefined>,
  toFile: SdkToFile | undefined,
): Promise<Array<SdkArgument | undefined>> {
  return Promise.all(
    leadingArguments.map(async (value) =>
      value === undefined ? undefined : openValue(value, toFile),
    ),
  );
}

/**
 * Checks that the SDK can build every file argument of a call.
 *
 * @param call - the call.
 * @param toFile - the SDK's `toFile`, `undefined` when it exports none.
 * @returns one fault per `bytes` or `stream` argument when there is no `toFile`; none otherwise. A
 *   `path` argument needs no `toFile`.
 */
export function checkFileArguments(call: IScenarioCall, toFile: SdkToFile | undefined): string[] {
  if (toFile !== undefined) {
    return [];
  }

  return Object.entries(call.args ?? {}).flatMap(([name, value]) =>
    isFileReference(value) && value.$file.source !== 'path'
      ? [`file argument '${name}' needs toFile, and the SDK exports none`]
      : [],
  );
}
