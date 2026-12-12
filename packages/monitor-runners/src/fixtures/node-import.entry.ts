import { sep } from 'node:path';

/** A Workers entry that imports a Node built-in, which the runtime build must refuse. */
export const separator = sep;
