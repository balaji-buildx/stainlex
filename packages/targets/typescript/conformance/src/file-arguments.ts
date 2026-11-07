import { createReadStream, readFileSync } from 'node:fs';

import type {
  IDriverFileArgument,
  IDriverFileArgumentValue,
} from './interfaces/i-driver-file-argument';
import type { IJsonObject, JsonValue } from './interfaces/i-json-value';
import type { IPreparedCall } from './interfaces/i-prepared-call';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { ISdkArgumentObject, SdkArgument } from './interfaces/i-sdk-argument';
import type { ISdkFileOptions } from './interfaces/i-sdk-file-options';
import type { SdkToFile } from './interfaces/i-sdk-module';

/**
 * Narrows a value to a file argument the harness wrote, `{ $file: { path, name, type, source } }`.
 *
 * @param value - an argument value.
 * @returns whether it is a JSON object with a `$file` object.
 */
function isFileArgumentValue(
  value: JsonValue | undefined,
): value is IJsonObject & IDriverFileArgumentValue {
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
 * @param toFile - the SDK's `toFile`.
 * @returns `fs.createReadStream(path)` for `path`, or, when it has a `type` and the SDK a `toFile`,
 *   `await toFile(fs.createReadStream(path), name, { type })`, because a read stream carries no media
 *   type and the declared one must be sent (OD-35); `await toFile(readFileSync(path), name, { type })`
 *   for `bytes`; `await toFile(<async iterable of the file>, name, { type })` for `stream`.
 * @throws TypeError for a `bytes` or `stream` argument with no `toFile`. `checkFileArguments` faults
 *   such a call before it runs, so this never fires; no other input is ever substituted.
 */
async function openFileArgument(
  file: IDriverFileArgument,
  toFile: SdkToFile | undefined,
): Promise<SdkArgument> {
  if (file.source === 'path') {
    return file.type === undefined || toFile === undefined
      ? createReadStream(file.path)
      : toFile(createReadStream(file.path), file.name, { type: file.type });
  }
  if (toFile === undefined) {
    throw new TypeError(`file argument '${file.name}' needs toFile, and the SDK exports none`);
  }
  const options: ISdkFileOptions = file.type === undefined ? {} : { type: file.type };
  const content = file.source === 'bytes' ? readFileSync(file.path) : readChunks(file.path);

  return toFile(content, file.name, options);
}

/**
 * Copies one argument, opening it when it is a file argument.
 *
 * @param value - an argument: a positional value, or a member of the params object.
 * @param toFile - the SDK's `toFile`.
 * @returns the opened file, or a deep copy of the JSON. A `$file` deeper in the value is copied as
 *   JSON, never opened: the loader refuses one, and the runner never writes its file.
 */
function openArgument(value: JsonValue, toFile: SdkToFile | undefined): Promise<SdkArgument> {
  return isFileArgumentValue(value)
    ? openFileArgument(value.$file, toFile)
    : Promise.resolve(structuredClone(value));
}

/**
 * Copies the params object, opening each of its own members that is a file argument.
 *
 * @param params - the params object.
 * @param toFile - the SDK's `toFile`.
 * @returns the copy.
 */
async function openParams(params: JsonValue, toFile: SdkToFile | undefined): Promise<SdkArgument> {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    return structuredClone(params);
  }
  const entries = await Promise.all(
    Object.entries(params).map(
      async ([key, value]) => [key, await openArgument(value, toFile)] as const,
    ),
  );
  const opened: ISdkArgumentObject = Object.fromEntries(entries);

  return opened;
}

/**
 * Builds one invocation's leading arguments: a fresh copy of each, with every argument-level file
 * argument opened. Those are the positional values and the params object's own members, exactly the
 * scenario's top-level `args` values.
 *
 * @param prepared - the call; its leading arguments, whether the last is the params object, and the
 *   SDK's `toFile`.
 * @returns the arguments to pass the method. A fresh copy each time, so an SDK that changes what it is
 *   given cannot leak that change into another invocation, and a stream is never read twice.
 */
export function openLeadingArguments(
  prepared: IPreparedCall,
): Promise<Array<SdkArgument | undefined>> {
  const { leadingArguments, hasParamsArgument, context } = prepared;
  const paramsIndex = hasParamsArgument ? leadingArguments.length - 1 : -1;

  return Promise.all(
    leadingArguments.map(async (value, index) => {
      if (value === undefined) {
        return undefined;
      }
      return index === paramsIndex
        ? openParams(value, context.toFile)
        : openArgument(value, context.toFile);
    }),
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
    isFileArgumentValue(value) && value.$file.source !== 'path'
      ? [`file argument '${name}' needs toFile, and the SDK exports none`]
      : [],
  );
}
