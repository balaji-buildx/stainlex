import readFileReader from './requires-fs.cjs';

/** A Workers entry whose CommonJS dependency requires a Node built-in, which the runtime build must refuse. */
export const reader = readFileReader;
