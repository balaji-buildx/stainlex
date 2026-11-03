import { sep } from 'node:path';

/**
 * Writes an operating-system path with `/` separators, the one spelling paths take inside the
 * pipeline and in every message, so output does not depend on the machine (P3).
 *
 * @param path - a path in the operating system's spelling.
 * @returns the same path, `/`-separated.
 */
export const toPosixPath = (path: string): string => path.split(sep).join('/');
