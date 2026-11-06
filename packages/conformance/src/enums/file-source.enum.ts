/**
 * How the driver hands a file argument to the SDK (M2b task 64, MB-17).
 */
export enum FileSource {
  /** `fs.createReadStream(path)`. */
  path = 'path',
  /** `await toFile(readFileSync(path), name, { type })`. */
  bytes = 'bytes',
  /** `await toFile(<an async iterable over the file>, name, { type })`. */
  stream = 'stream',
}
