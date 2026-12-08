import { ConflictMeasurementVerdict } from './enums/conflict-measurement-verdict.enum.js';
import type { IAdoptionRegenerationFixture } from './interfaces/i-adoption-regeneration-fixture.js';
import type { IUnadoptedFixture } from './interfaces/i-unadopted-fixture.js';
import { phase3Owner, referenceCache } from './parity-run-support.js';

/**
 * Why a fixture is not adopted though its writer is shipped (Python 520-P, Go 520-G; checked
 * 2026-12-06): its pinned tree holds no `.release-please-manifest.json` and no
 * `release-please-config.json`, so there is no release state to adopt or continue from, and a
 * manifest and config written for the test would be invented, not observed.
 */
const noReleaseStateReason =
  'The writer is shipped (Python 520-P, Go 520-G), but the pinned tree holds no .release-please-manifest.json and no release-please-config.json, so adoption has no release state to carry across and the release PR has no manifest to continue from; writing them for the test would invent them.';

/** Who supplies a pin that carries its release files. */
const releaseStateOwner =
  'Fixture re-pin (M7 close): pin an SDK commit that holds its release-please files, then add it here';

/**
 * The adoption fixtures task 641 adopts and regenerates 10 times: every matrix row marked `adopt`
 * whose target `stainlex adopt` builds today (lumaai since task py-adopt, 2026-12-06).
 *
 * @remarks
 * hypeman-ts's real C0 is `src/lib/` (`cp.ts`, `push.ts`, `index.ts`, laid from the pin); the TypeScript
 * overlay is laid as well, because the real C0 holds only new files and so could never conflict.
 * The layout is constructed (ON-13 item 3: the branches are not fetched; no network beyond localhost).
 * `pinnedTreeRefusals` is what a real `adopt` of the pinned tree raises on 5571e391 (observed
 * 2026-12-05, 142 before the TypeScript check-2 work merged): 126 public-surface items the TypeScript
 * writer does not match yet.
 */
export const adoptionRegenerationFixtures: IAdoptionRegenerationFixture[] = [
  {
    fixtureId: 'hypeman-ts-22f83f9d',
    specPath: `${referenceCache}/hypeman-9f6b1712-openapi.yaml`,
    configPath: 'test/fixtures/config/real/kernel-hypeman-9f6b1712/stainless.yml',
    pinnedTree: `${referenceCache}/hypeman-ts-22f83f9d-source`,
    target: 'typescript',
    productionRepo: 'kernel/hypeman-ts',
    realCustomDirectories: ['src/lib'],
    overlayLanguage: 'typescript',
    // Its config also has a `go` target (kernel/hypeman-go), which this repository does not hold and
    // which `build --integrate` builds since the Go writer shipped (520-G).
    selectedTargets: ['typescript'],
    specPatchVariants: [],
    releaseFiles: ['.release-please-manifest.json', 'release-please-config.json', 'CHANGELOG.md'],
    expectedCustomPaths: [
      'README.md',
      'src/lib/cp.ts',
      'src/lib/push.ts',
      'src/lib/index.ts',
      'src/lib/adoption-greeting.ts',
    ],
    unresolvedPackages: ['ws', 'dockerode', 'tar-stream'],
    checkerPythonMinor: null,
    // Observed: no SDK source file changes when the anchor operation's description changes.
    isOperationDescriptionWritten: false,
    // Observed: patch 10 marks the anchor operation deprecated in its resource file.
    isOperationDeprecationWritten: true,
    regenerationRefusal: null,
    // Patch 09 changes the line the overlay edited, by design.
    conflictedRegenerations: [9],
    conflictVerdict: ConflictMeasurementVerdict.thin,
    implicitVersionFile: 'package.json',
    // 126 → 82 after merging TypeScript round 4b (observed 2026-12-06, task py-adopt fix round 1); 82 → 81
    // (parity round 5, `Resources#gpu`); 81 → 75 (H5, 2026-12-06: `instances.logs` and `builds.events` stream, and
    // `InstanceLogsResponse` is exported, as the pinned tree has them).
    pinnedTreeRefusals: [{ code: 'Adoption/PublicSurfaceDrift', count: 75 }],
    layoutNote:
      "constructed: G0 is stainlex's own build of the pinned spec and config at the manifest version 0.2.2; N0 is G0 plus the real src/lib and the synthetic TypeScript overlay, then the pinned release files, tagged v0.2.2. G0's build and every regeneration take --target typescript (D110; since 520-G, 2026-12-06)",
  },
  {
    fixtureId: 'lumaai-python-6360134a',
    specPath: `${referenceCache}/lumaai-5834633b-openapi.yaml`,
    configPath: `${referenceCache}/lumaai-5834633b-openapi.stainless.yml`,
    pinnedTree: `${referenceCache}/lumaai-python-6360134a-source`,
    target: 'python',
    productionRepo: 'lumalabs/lumaai-python',
    realCustomDirectories: ['src/lumaai/lib', 'src/luma_ai/lib'],
    overlayLanguage: 'python',
    // Its config also has a `node` target (lumalabs/lumaai-node), which this repository does not hold.
    selectedTargets: ['python'],
    // User decision 2026-12-06 (M7 close triage B-6 (a)): patch 07 is the Python variant.
    specPatchVariants: [
      {
        replacedFile: '07-add-optional-header.yml',
        variantFile: 'python/07-add-optional-query-flag.yml',
        reason:
          'The shared patch 07 adds a scalar header parameter, which no pinned Stainless Python SDK shows, so the Python writer refuses it ("a header parameter", F22, UNCONFIRMED); that refusal stays, owned by phase 3. By the user decision of 2026-12-06 (M7 close triage B-6 (a)), lumaai takes a comparable request-side addition in a shape a pin shows: an optional boolean query parameter beside the body. honcho-python shows query arguments beside a body (H resources/workspaces/workspaces.py:138-140@9be4f05) and an optional boolean query argument, reverse, beside a body (H resources/workspaces/sessions/messages.py:189-193@9be4f05).',
      },
    ],
    releaseFiles: ['.release-please-manifest.json', 'release-please-config.json', 'CHANGELOG.md'],
    expectedCustomPaths: [
      'README.md',
      'src/lumaai/lib/.keep',
      'src/luma_ai/lib/.keep',
      'src/lumaai/lib/adoption_greeting.py',
    ],
    unresolvedPackages: [],
    // G0's `.python-version` (3.9.18). Without the venv the vet's pyright cannot resolve pytest,
    // respx, nox or httpx_aiohttp, and a regeneration that adds a test opens a review whose
    // resolution can never land (observed 2026-12-06).
    checkerPythonMinor: '3.9',
    // Observed 2026-12-06 (task patch07): the Python writer writes the anchor operation's
    // description into its method docstring, so patch 08 changes a source file.
    isOperationDescriptionWritten: true,
    // Observed 2026-12-06 (task patch07): patch 10 changes no SDK source file; the Python writer
    // writes no deprecation for an operation (F22, "a deprecation line", UNCONFIRMED, not written).
    isOperationDeprecationWritten: false,
    // Observed 2026-12-06 (task py-adopt): from patch 02 the Python writer refused the anchor
    // operation (generations.create and generations.video.create, both POST /generations/video),
    // "query and body parameters together". Task py-writer-gaps (2026-12-06) writes that shape, so
    // regenerations 1 to 6 built; the shared patch 07's scalar header X-Adoption-Trace stayed refused
    // ("a header parameter", F22, UNCONFIRMED: no pin shows one), and 7 to 10 built nothing. Since
    // task patch07 (2026-12-06) lumaai takes the Python variant of patch 07 (specPatchVariants above),
    // so all 10 build and patch 09 conflicts on the overlay's edited line (Generation.id, located
    // by the Python overlay's `after`), as on hypeman-ts.
    regenerationRefusal: null,
    conflictedRegenerations: [9],
    conflictVerdict: ConflictMeasurementVerdict.thin,
    // Observed 2026-12-06 with the checker venv: exactly check 2's 10 runtime vintage rows.
    pinnedTreeRefusals: [{ code: 'Adoption/PublicSurfaceDrift', count: 10 }],
    implicitVersionFile: 'pyproject.toml',
    layoutNote:
      "constructed: G0 is stainlex's own build of the pinned spec and the pinned config's own bytes with --target python (D110: the workspace holds only this clone), at the manifest version 1.18.2; N0 is G0 plus the real lib/ directories (only their .keep files) and the synthetic Python overlay, then the pinned release files, tagged v1.18.2. Adopt and every regeneration read the same bytes, the regenerations with --target python",
  },
];

/**
 * The adoption fixtures task 641 does not adopt, each with its reason and owner, so the report's table
 * covers every matrix row marked `adopt`.
 */
export const unadoptedFixtures: IUnadoptedFixture[] = [
  {
    fixtureId: 'onebusaway-python-1.31.0',
    reason: noReleaseStateReason,
    owner: releaseStateOwner,
  },
  {
    fixtureId: 'onebusaway-go-1.16.0',
    reason: noReleaseStateReason,
    owner: releaseStateOwner,
  },
  {
    fixtureId: 'hypeman-go-0.21.0',
    reason:
      'The Go writer is shipped (520-G), and a probe on 2026-12-06 took the constructed layout through adopt (exit 0), the build mode, the release PR (release: 0.21.1), its merge and the tag v0.21.1. It is not measured here: this suite and the custom-code overlay assume a src/ source root and a leading-slash path string, where a Go module sits at its root and writes path := "health"; the released version is written into G0 only at a `version` key, where Go keeps it as PackageVersion in internal/version.go (an extra-file, not an implicit version file); and its real regenerations.json revisions are hashes whose specs are not cached.',
    owner:
      'A follow-up task (owner F46): generalise the source root, the overlay path placeholder and the version-file rule, measure the 10 regenerations, then add it here and run the success criterion 7 Go leg on it',
  },
  {
    fixtureId: 'isaacus-python-12b6674c',
    reason: 'Refused by later-phase keys (4 Config/NotYetHonoured); re-owned by D107.',
    owner: phase3Owner,
  },
  {
    fixtureId: 'isaacus-typescript-3c85fd30',
    reason: 'Refused by later-phase keys (4 Config/NotYetHonoured); re-owned by D107.',
    owner: phase3Owner,
  },
  {
    fixtureId: 'grid-js-sdk-f876a478',
    reason: 'Refused (2 Config/NotYetHonoured, 45 Unsupported/NotYetWritten); re-owned by D107.',
    owner: phase3Owner,
  },
];
