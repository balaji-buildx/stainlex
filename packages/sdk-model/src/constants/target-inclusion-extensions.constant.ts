/** The extension that skips a schema's placement, `true` or a language list (F7, F8). */
export const skipExtensionName = 'x-stainless-skip';

/** The extensions that skip a schema's placement, each `true` or a language list. */
export const skipExtensionNames = [skipExtensionName, 'x-stainless-model-skip'] as const;

/** The extension that lists the only targets a schema is written for. */
export const onlyExtensionName = 'x-stainless-model-only';

/** Every extension that sets the targets a schema is written for, and the deprecation message. */
export const useExtensionNames = [
  ...skipExtensionNames,
  onlyExtensionName,
  'x-stainless-deprecation-message',
] as const;
