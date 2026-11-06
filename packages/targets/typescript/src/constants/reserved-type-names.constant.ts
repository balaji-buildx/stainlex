/** The list type's name, written as `Array<T>` (F21). */
export const arrayTypeName = 'Array';

/** The string-keyed map type's name, written as `Record<string, T>` (F21). */
export const mapTypeName = 'Record';

/**
 * The global types the TypeScript writer names unqualified inside type members.
 *
 * @remarks
 * The one source of these names. The writer renders arrays and maps with them
 * (`TypeDeclarationService`) and reports them as `ITargetWriter.reservedTypeNames`, so nested type
 * naming never gives a nested type one of them: inside its namespace it would hide the global
 * (ruling M33, D46). Sorted, as the SDK model source's union of every writer's names is.
 */
export const reservedTypeNames: readonly string[] = [arrayTypeName, mapTypeName];
