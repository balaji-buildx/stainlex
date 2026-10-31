import type { IWriterGlobalTypeNames } from '../interfaces/i-writer-global-type-names.js';

/**
 * The global types the TypeScript writer names inside type members: `Array<T>` and
 * `Record<string, T>` (F21).
 *
 * @remarks
 * The one source of these names: the writer renders arrays and maps with them, and nested type
 * naming (F7) never gives a nested type one of them, because inside its namespace it would hide the
 * global (ruling M33). A writer that names another global in members adds it here.
 */
export const writerGlobalTypeNames: IWriterGlobalTypeNames = { array: 'Array', map: 'Record' };
