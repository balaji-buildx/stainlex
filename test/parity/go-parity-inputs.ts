import type { IPreviewParityInput } from './interfaces/i-preview-parity-input.js';

/** The cache `pnpm reference:fetch` stores the Go pins in. */
const referenceCache = 'test/reference/.cache';

/**
 * The inputs of every Go row of the fixture matrix (`fixture-matrix.ts`) that a check runs on, in its
 * order. knock-go 1.5.0 is tier D (no spec reproduced, no check runs), so it has no input; no other
 * Go pin qualified (reference-sdks-v2 §1).
 *
 * @remarks
 * - hypeman-go builds from the committed real config `kernel/hypeman@ebac6953`, whose config and spec
 *   match the SDK by MD5 (m4-design-v1, the hypeman-go row); OneBusAway go from the committed real
 *   config of reference-sdks-v2 §2.
 * - anthropic-sdk-go builds from the stainlex-derived compile config whose `targets.go` task 629
 *   cited from the published SDK at `80df704`, cut to `go` alone, on its own pinned spec (`04225437`).
 */
export const goParityInputs: readonly IPreviewParityInput[] = [
  {
    fixtureId: 'anthropic-sdk-go-1.31.0',
    configPath: 'test/parity/anthropic-0.85.0/compile.stainless.yml',
    configSha256: null,
    isDerivedConfig: true,
    referencePath: 'test/reference/anthropic-sdk-go-1.31.0/reference.json',
    baselineDirectory: `${referenceCache}/anthropic-sdk-go-1.31.0-source`,
    baselineRef: 'refs/tags/v1.31.0',
    baselineNote:
      "R0: the release tag v1.31.0's tree at 80df704e, only the paths reference.json pins (no examples/).",
  },
  {
    fixtureId: 'hypeman-go-0.21.0',
    configPath: 'test/fixtures/config/real/kernel-hypeman-ebac6953/stainless.yml',
    configSha256: null,
    isDerivedConfig: false,
    referencePath: 'test/reference/hypeman-go-0.21.0/reference.json',
    baselineDirectory: `${referenceCache}/hypeman-go-0.21.0-source`,
    baselineRef: 'refs/heads/next',
    baselineNote:
      "The pinned commit's tree at 8dd4897f (v0.21.0), only the paths reference.json pins (no examples/). The pin is a `next` commit (reference-sdks-v2 §4), so it holds the real hand-written lib/.",
  },
  {
    fixtureId: 'onebusaway-go-1.16.0',
    configPath: 'test/fixtures/config/real/OneBusAway-sdk-config/stainless.yml',
    configSha256: null,
    isDerivedConfig: false,
    referencePath: 'test/reference/onebusaway-go-1.16.0/reference.json',
    baselineDirectory: `${referenceCache}/onebusaway-go-1.16.0-source`,
    baselineRef: 'refs/tags/v1.16.0',
    baselineNote:
      "R0: the release tag v1.16.0's tree at f279718b, only the paths reference.json pins. Its generated/next branches are not public at the pin (reference-sdks-v2 §4): layout constructed.",
  },
];
