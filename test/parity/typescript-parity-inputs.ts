import type { ITypescriptParityInput } from './interfaces/i-typescript-parity-input.js';

/** The cache `pnpm reference:fetch` stores the tier A pins in. */
const referenceCache = 'test/reference/.cache';

/** What the tier A pins share: a real config and the pinned SDK tree as `reference.json` lists it. */
const pinnedTreeNote =
  "The pinned commit's tree, only the paths reference.json pins (src/, tests/, scripts/, the manifests, the lockfile and jest.config.ts, D106). The pin is a `next` commit (reference-sdks-v2 §4), so it holds any custom code `next` carries.";

/**
 * The inputs of every TypeScript row of the fixture matrix (`fixture-matrix.ts`), in its order.
 *
 * @remarks
 * - The tier A configs are the hash-verified ones of reference-sdks-v2 §2, in `test/fixtures/config/real`.
 * - anthropic 0.85.0 has no pinned SDK source: its `reference.json` pins the tests, scripts,
 *   tsconfigs, `yarn.lock` and `jest.config.ts` only. Its baseline takes `src/` and `package.json` from the published `@anthropic-ai/sdk`
 *   0.85.0 the lockfile installs (integrity-checked by pnpm); that the published `src/` equals the
 *   tag's is UNCONFIRMED. Its surface is read from `src/index.ts`, as the new SDK's is, because the
 *   published `index.d.ts` is left out.
 */
export const typescriptParityInputs: readonly ITypescriptParityInput[] = [
  {
    fixtureId: 'anthropic-sdk-typescript-0.85.0',
    configPath: 'test/parity/anthropic-0.85.0/compile.stainless.yml',
    isDerivedConfig: true,
    referencePath: 'test/parity/anthropic-0.85.0/reference.json',
    cacheDirectory: 'test/parity/.cache',
    baselineSources: [
      { directory: 'node_modules/@anthropic-ai/sdk', entries: ['package.json', 'src'] },
      { directory: 'test/parity/.cache/anthropic-0.85.0-tests', entries: [] },
    ],
    baselineRef: 'refs/tags/sdk-v0.85.0',
    baselineNote:
      'Assembled: src/ and package.json of the published @anthropic-ai/sdk 0.85.0, then the tests, scripts, tsconfigs, yarn.lock and jest.config.ts pinned at 43686025 (sdk-v0.85.0).',
  },
  {
    fixtureId: 'isaacus-typescript-3c85fd30',
    configPath: 'test/fixtures/config/real/isaacus-dev-openapi/stainless.yml',
    isDerivedConfig: false,
    referencePath: 'test/reference/isaacus-typescript-3c85fd30/reference.json',
    cacheDirectory: referenceCache,
    baselineSources: [
      { directory: `${referenceCache}/isaacus-typescript-3c85fd30-source`, entries: [] },
    ],
    baselineRef: 'refs/heads/next',
    baselineNote: pinnedTreeNote,
  },
  {
    fixtureId: 'hypeman-ts-22f83f9d',
    configPath: 'test/fixtures/config/real/kernel-hypeman-9f6b1712/stainless.yml',
    isDerivedConfig: false,
    referencePath: 'test/reference/hypeman-ts-22f83f9d/reference.json',
    cacheDirectory: referenceCache,
    baselineSources: [{ directory: `${referenceCache}/hypeman-ts-22f83f9d-source`, entries: [] }],
    baselineRef: 'refs/heads/next',
    baselineNote: pinnedTreeNote,
  },
  {
    fixtureId: 'grid-js-sdk-f876a478',
    configPath: 'test/fixtures/config/real/lightsparkdev-grid-api-30fbd622/stainless.yml',
    isDerivedConfig: false,
    referencePath: 'test/reference/grid-js-sdk-f876a478/reference.json',
    cacheDirectory: referenceCache,
    baselineSources: [{ directory: `${referenceCache}/grid-js-sdk-f876a478-source`, entries: [] }],
    baselineRef: 'refs/heads/next',
    baselineNote: pinnedTreeNote,
  },
];
