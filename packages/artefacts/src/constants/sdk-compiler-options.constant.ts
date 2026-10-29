/**
 * The compiler options of a generated TypeScript SDK, shaped like lithic-node v0.143.0's
 * `tsconfig.json` (F21).
 *
 * @remarks
 * CommonJS with Node module resolution, because the generated imports are extensionless
 * (`./core/error`). `isolatedModules` is off and `verbatimModuleSyntax` is left unset, as in
 * lithic-node, so the SDK's plain `import { type X }` and class-merging idioms compile. The target
 * is ES2020, never ES5: the runtime relies on native `fetch`, `AbortSignal` and `Promise`.
 * `types` is not set, so `@types/node` and `@types/jest` are both picked up from `node_modules`.
 * `paths` is added per SDK, because it names the package.
 */
export const sdkCompilerOptions = {
  target: 'es2020',
  lib: ['es2020'],
  module: 'commonjs',
  moduleResolution: 'node',
  esModuleInterop: true,
  noEmit: true,
  resolveJsonModule: true,
  forceConsistentCasingInFileNames: true,
  strict: true,
  noImplicitAny: true,
  strictNullChecks: true,
  strictFunctionTypes: true,
  strictBindCallApply: true,
  strictPropertyInitialization: true,
  noImplicitThis: true,
  noImplicitReturns: true,
  alwaysStrict: true,
  exactOptionalPropertyTypes: true,
  noUncheckedIndexedAccess: true,
  noImplicitOverride: true,
  noPropertyAccessFromIndexSignature: true,
  isolatedModules: false,
  skipLibCheck: true,
};
