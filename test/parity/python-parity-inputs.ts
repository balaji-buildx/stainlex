import type { IPreviewParityInput } from './interfaces/i-preview-parity-input.js';

/** The cache `pnpm reference:fetch` stores the Python pins in. */
const referenceCache = 'test/reference/.cache';

/** What a `next`-commit baseline is. */
const nextCommitNote =
  "The pinned commit's tree, only the paths reference.json pins (src/, tests/, scripts/, the manifests). The pin is a `next` commit (reference-sdks-v2 §4), so it holds any custom code `next` carries.";

/** What the two fetch-only Python pins' baselines are. */
const fetchOnlyPinNote =
  "The pinned commit's tree, only the paths reference.json pins. Whether a public generated/next pair exists at the pin is UNCONFIRMED (reference-sdks-v2 §4 did not check it), so the pin is committed as `next`.";

/**
 * The inputs of every Python row of the fixture matrix (`fixture-matrix.ts`) that a check runs on, in
 * its order. openai-python 2.54.0 is surface only (no check runs), so it has no input.
 *
 * @remarks
 * - isaacus-python and OneBusAway python build from the committed real configs of reference-sdks-v2
 *   §2; honcho and lumaai from their fetched configs, hash-checked against `reference.json`.
 * - anthropic-sdk-python builds from the stainlex-derived compile config whose `targets.python` task
 *   629 cited from the published SDK at `40155dac`, cut to `python` alone.
 */
export const pythonParityInputs: readonly IPreviewParityInput[] = [
  {
    fixtureId: 'anthropic-sdk-python-0.90.0',
    configPath: 'test/parity/anthropic-0.85.0/compile.stainless.yml',
    configSha256: null,
    isDerivedConfig: true,
    referencePath: 'test/reference/anthropic-sdk-python-0.90.0/reference.json',
    baselineDirectory: `${referenceCache}/anthropic-sdk-python-0.90.0-source`,
    baselineRef: 'refs/tags/v0.90.0',
    baselineNote:
      "R0: the release tag v0.90.0's tree at 40155dac, only the paths reference.json pins.",
  },
  {
    fixtureId: 'isaacus-python-12b6674c',
    configPath: 'test/fixtures/config/real/isaacus-dev-openapi/stainless.yml',
    configSha256: null,
    isDerivedConfig: false,
    referencePath: 'test/reference/isaacus-python-12b6674c/reference.json',
    baselineDirectory: `${referenceCache}/isaacus-python-12b6674c-source`,
    baselineRef: 'refs/heads/next',
    baselineNote: nextCommitNote,
  },
  {
    fixtureId: 'onebusaway-python-1.31.0',
    configPath: 'test/fixtures/config/real/OneBusAway-sdk-config/stainless.yml',
    configSha256: null,
    isDerivedConfig: false,
    referencePath: 'test/reference/onebusaway-python-1.31.0/reference.json',
    baselineDirectory: `${referenceCache}/onebusaway-python-1.31.0-source`,
    baselineRef: 'refs/tags/v1.31.0',
    baselineNote:
      "R0: the release tag v1.31.0's tree at b90fe1f1, only the paths reference.json pins. Its generated/next branches are not public at the pin (reference-sdks-v2 §4).",
  },
  {
    fixtureId: 'honcho-python-core-9be4f056',
    configPath: `${referenceCache}/honcho-d0fe5dad-openapi.stainless.yml`,
    configSha256: '35f34c65f367f473c411be9701d26724c249bb64463fda6fb2e574b061333de5',
    isDerivedConfig: false,
    referencePath: 'test/reference/honcho-python-core-9be4f056/reference.json',
    baselineDirectory: `${referenceCache}/honcho-python-core-9be4f056-source`,
    baselineRef: 'refs/heads/next',
    baselineNote: fetchOnlyPinNote,
  },
  {
    fixtureId: 'lumaai-python-6360134a',
    configPath: `${referenceCache}/lumaai-5834633b-openapi.stainless.yml`,
    configSha256: '5da4c0e8cfe4c2e0cbaf6b0751c4c8956466fb30426252d3c005d3b0be0fef73',
    isDerivedConfig: false,
    referencePath: 'test/reference/lumaai-python-6360134a/reference.json',
    baselineDirectory: `${referenceCache}/lumaai-python-6360134a-source`,
    baselineRef: 'refs/heads/next',
    baselineNote: fetchOnlyPinNote,
  },
];
