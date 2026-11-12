/**
 * Builds a command's own typed exception from a failed file read or write.
 *
 * @param action - `read` or `write`.
 * @param reason - the operating system's message.
 * @returns the exception to throw.
 */
export type IIoFailureMapper = (action: 'read' | 'write', reason: string) => Error;
