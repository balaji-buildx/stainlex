// No runtime import: `apps/cli/tools/bundle-cli.mjs` loads this file with Node's type stripping
// before anything is built, so only an erasable `import type` may appear here.

/**
 * Where, under the CLI bundle's shipped tree (`dist/tree/`), the bundle step writes Prism as one CommonJS file (release
 * 0.1, R-8, task 1106), and where `PrismMockServer` looks for it first.
 */
export const shippedPrismEntry = 'prism/prism.cjs';
