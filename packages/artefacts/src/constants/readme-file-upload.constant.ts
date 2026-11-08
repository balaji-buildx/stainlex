/**
 * The file the `file_uploads` example reads from disk when the slot sets no `file_path`: the
 * default the config schema gives it (`my/file.txt`, [S] in the config reference).
 */
export const defaultReadmeUploadPath = 'my/file.txt';

/** The file the `file_uploads` example makes from bytes in memory, through `toFile`. */
export const readmeInMemoryUploadCode = "await toFile(Buffer.from('my bytes'), 'file.txt')";
