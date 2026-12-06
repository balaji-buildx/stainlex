import type { IAdoptionRegenerationFixture } from './interfaces/i-adoption-regeneration-fixture.js';
import type { IUnadoptedFixture } from './interfaces/i-unadopted-fixture.js';
import { phase3Owner, referenceCache } from './parity-run-support.js';

/** Why a Go fixture writes no T1: `adopt` builds only shipped targets, and the Go writer is preview. */
const previewWriterReason =
  'stainlex adopt and build --integrate build only shipped targets; the Go writer is still releaseState preview, so step 3 writes no T1 (Adoption/NoRegeneratedTree, exit 1) and build --integrate writes no tree.';

/**
 * Why a Python fixture is not adopted now that the Python writer is shipped (520-P, checked
 * 2026-12-06 for task 642): its pinned tree holds no `.release-please-manifest.json` and no
 * `release-please-config.json`, so there is no release state to adopt or continue from, and a
 * manifest and config written for the test would be invented, not observed.
 */
const pythonNoReleaseStateReason =
  'The Python writer is shipped (520-P), but the pinned tree holds no .release-please-manifest.json and no release-please-config.json, so adoption has no release state to carry across and the release PR has no manifest to continue from; writing them for the test would invent them.';

/** Who supplies a Python pin that carries its release files. */
const pythonReleaseStateOwner =
  'Fixture re-pin (M7 close): pin a Python SDK commit that holds its release-please files, then add it here';

/** Who promotes the Go writer. */
const writerPromotionOwner = 'Task 472: promote the Go writer to shipped';

/**
 * The adoption fixtures task 641 adopts and regenerates 10 times: every matrix row marked `adopt`
 * (plus lumaai, which the dispatch named) whose target `stainlex adopt` builds today.
 *
 * @remarks
 * hypeman-ts's real C0 is `src/lib/` (`cp.ts`, `push.ts`, `index.ts`, laid from the pin); the TypeScript
 * overlay is laid as well, because the real C0 holds only new files and so could never conflict.
 * The layout is constructed (ON-13 item 3: the branches are not fetched; no network beyond localhost).
 * `pinnedTreeRefusals` is what a real `adopt` of the pinned tree raises on 5571e391 (observed
 * 2026-12-05, 142 before the TypeScript check-2 work merged): 126 public-surface items the TypeScript
 * writer does not match yet. Re-observed in parity round 5 (2026-12-06): 81. The 126 predates task 639's
 * TypeScript round 4b merge (hypeman check 2 124 to 80), which this count was not re-recorded for; round 5
 * then writes the `| null` of `Resources#gpu`, a use of the nullable component `GPUResourceStatus`.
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
    releaseFiles: ['.release-please-manifest.json', 'release-please-config.json', 'CHANGELOG.md'],
    implicitVersionFile: 'package.json',
    pinnedTreeRefusals: [{ code: 'Adoption/PublicSurfaceDrift', count: 81 }],
    layoutNote:
      "constructed: G0 is stainlex's own build of the pinned spec and config at the manifest version 0.2.2; N0 is G0 plus the real src/lib and the synthetic TypeScript overlay, then the pinned release files, tagged v0.2.2",
  },
];

/**
 * The adoption fixtures task 641 does not adopt, each with its reason and owner, so the report's table
 * covers every matrix row marked `adopt` (and lumaai).
 */
export const unadoptedFixtures: IUnadoptedFixture[] = [
  {
    fixtureId: 'lumaai-python-6360134a',
    reason: `Matrix adopt: false (632 ruling: public generated/next pair UNCONFIRMED). ${pythonNoReleaseStateReason}`,
    owner: pythonReleaseStateOwner,
  },
  {
    fixtureId: 'onebusaway-python-1.31.0',
    reason: pythonNoReleaseStateReason,
    owner: pythonReleaseStateOwner,
  },
  {
    fixtureId: 'onebusaway-go-1.16.0',
    reason: previewWriterReason,
    owner: writerPromotionOwner,
  },
  {
    fixtureId: 'hypeman-go-0.21.0',
    reason: `Its build still refuses (4 Unsupported/NotYetWritten), and its real regenerations.json revisions are hashes whose specs are not cached (fetching them needs the network). ${previewWriterReason}`,
    owner: `Go writer fix rounds (task 639), then ${writerPromotionOwner}`,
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
