/**
 * The settings of a generated SDK's `jest.config.ts` other than its module mapper, which names the
 * package (F34, F35).
 *
 * @remarks
 * Declared once here because two configs are built from them: the `jest.config.ts` the SDK ships,
 * and the check-only Jest config stainlex runs the SDK's tests with from outside its tree, which
 * must behave exactly like it.
 */
export const sdkJestConfig = {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/scripts/'],
};

/**
 * What {@link sdkJestConfig}'s `preset` expands to: ts-jest's default ESM preset.
 *
 * @remarks
 * The check-only Jest config cannot name the preset, because Jest resolves the preset's own
 * `'ts-jest'` transformer from the SDK's directory, where nothing is installed. It writes the
 * expansion instead, with ts-jest's path resolved from stainlex's installation. The spec of
 * `TypeScriptPackageFilesService` pins these values to ts-jest's own `createDefaultEsmPreset()`.
 */
export const sdkJestPresetExpansion = {
  extensionsToTreatAsEsm: ['.ts', '.tsx', '.mts'],
  transformPattern: '^.+\\.m?tsx?$',
  transformOptions: { useESM: true },
};
