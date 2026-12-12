/** A Workers entry that reads the Node `process` global, which Workers has not got without `nodejs_compat`. */
export const workingDirectory = (): string => process.cwd();
