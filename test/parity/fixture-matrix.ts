import { FixtureCheck } from './enums/fixture-check.enum.js';
import { FixtureLanguage } from './enums/fixture-language.enum.js';
import { FixtureRegeneration } from './enums/fixture-regeneration.enum.js';
import { FixtureTier } from './enums/fixture-tier.enum.js';
import type { IParityFixture } from './interfaces/i-parity-fixture.js';

/** The label every tier B row carries (M7 design §3.4: "derived config"). */
const derivedConfigLabel = 'derived config';

/** Every check, for a fixture that runs and counts on all three. */
const allChecks: FixtureCheck[] = [
  FixtureCheck.check1,
  FixtureCheck.check2,
  FixtureCheck.check3Wire,
];

/** A tier C fixture's checks: never the wire check (D103 item 1), and only after the pairing probe. */
const noWireChecks: FixtureCheck[] = [FixtureCheck.check1, FixtureCheck.check2];

/** The source of a row that appendix §A lists by name. */
const namedRowSource = 'M7 design appendix §A row; reference-sdks-v2 §2 (tier, pin)';

/** The source of a TypeScript pin that task 600 found. */
const newTypescriptPinSource =
  'M7 design appendix §A "New TS pins" row; reference-sdks-v2 §1, §2 and §4 (task 600)';

/** The source of a Python pin that task 600b added. */
const newPythonPinSource =
  'M7 design appendix §A "New Python and Go pins" row; reference-sdks-v2 §8 (task 600b, ON-26)';

/** The note shared by the three Anthropic parity fixtures. */
const anthropicNote =
  'Checks 2 and 3 are measurements, not zero-failure claims; no adopt (D86). Branches not checked: parity fixture.';

/** The note shared by the TypeScript pins. */
const newTypescriptPinNote =
  'Synthetic regenerations follow the design list of 10 committed spec patches.';

/** The note shared by the two fetch-only Python pins. */
const newPythonPinNote =
  'Config pinned fetch-only (its repository declares no licence). Whether a generated/next pair is public at the pin: UNCONFIRMED, reference-sdks-v2 §4 did not check it. Adopt stays off until that check confirms a public pair; where none is public the layout is constructed.';

/**
 * Why lumaai is adopted (task py-adopt, 2026-12-06): the pinned inputs are the pinned SDK commit's.
 */
const lumaaiAdoptionNote =
  "Adopt on since 2026-12-06, on two confirmed facts. Public pair: generated and next are public branches of lumalabs/lumaai-python (reference-sdks-v2 §4, one read-only git ls-remote approved by the user, 2026-12-06); whether the pin 6360134a lies on either branch: UNCONFIRMED (a fetch was not approved), so the adoption layout is constructed (ON-13 item 3). Hash pairing: the pinned spec's MD5 (0d7c51a7...) and config's MD5 (8017bd14...) equal the pinned SDK's .stats.yml openapi_spec_hash and config_hash, the spec's SHA-256 equals the one in its openapi_spec_url, and stainlex's own build of the two writes the same .stats.yml hashes.";

/**
 * The M7 fixture matrix: appendix §A of the M7 design as updated by task 600 (and 600b), as a typed constant.
 *
 * @remarks
 * Committed before any verdict (task 632). Each row cites its page and section. The generic appendix rows
 * "New TS pins" and "New Python and Go pins" are replaced by the concrete pins task 600 found; no Go pin
 * beyond hypeman-go qualified (reference-sdks-v2 §1). `countedChecks` says where a row counts toward the
 * M4 success metric; the "at least 3 per language" bar counts tier A rows only (M7 design §3.4). Tier B
 * counts on check 1 only, labelled.
 */
export const fixtureMatrix: IParityFixture[] = [
  {
    id: 'anthropic-sdk-typescript-0.85.0',
    language: FixtureLanguage.typescript,
    surface: 'TS',
    pin: '0.85.0 (`43686025`)',
    tier: FixtureTier.b,
    checks: allChecks,
    countedChecks: [FixtureCheck.check1],
    label: derivedConfigLabel,
    adopt: false,
    regenerations: FixtureRegeneration.none,
    note: anthropicNote,
    source: namedRowSource,
  },
  {
    id: 'anthropic-sdk-python-0.90.0',
    language: FixtureLanguage.python,
    surface: 'Python, uv',
    pin: 'v0.90.0 `40155dac9afd9a8ae5d2bb70e1269a2c2671026e`',
    tier: FixtureTier.b,
    checks: allChecks,
    countedChecks: [FixtureCheck.check1],
    label: derivedConfigLabel,
    adopt: false,
    regenerations: FixtureRegeneration.none,
    note: anthropicNote,
    source: namedRowSource,
  },
  {
    id: 'anthropic-sdk-go-1.31.0',
    language: FixtureLanguage.go,
    surface: 'Go v2',
    pin: 'v1.31.0 `80df704eaf3b37a240e52bd22a46096637c6e2d7`',
    tier: FixtureTier.b,
    checks: allChecks,
    countedChecks: [FixtureCheck.check1],
    label: derivedConfigLabel,
    adopt: false,
    regenerations: FixtureRegeneration.none,
    note: anthropicNote,
    source: namedRowSource,
  },
  {
    id: 'isaacus-python-12b6674c',
    language: FixtureLanguage.python,
    surface: 'Python, Rye',
    pin: '`12b6674c5e050a83614c4f50fd0a6f848747aa94`',
    tier: FixtureTier.a,
    checks: allChecks,
    countedChecks: allChecks,
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.synthetic,
    note: 'Synthetic regenerations; C0 real if non-empty, else a committed overlay. Public generated/next pair.',
    source: namedRowSource,
  },
  {
    id: 'onebusaway-python-1.31.0',
    language: FixtureLanguage.python,
    surface: 'Python, Rye',
    pin: 'v1.31.0 `b90fe1f15304f94c8af9ef80c489d118039b48c4`',
    tier: FixtureTier.c,
    checks: noWireChecks,
    countedChecks: [],
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.synthetic,
    note: 'Checks 1 and 2 only after the pairing probe; adopt with a reasoned InputsUnpinned. Branches not public at the pin: layout constructed.',
    source: namedRowSource,
  },
  {
    id: 'openai-python-2.54.0',
    language: FixtureLanguage.python,
    surface: 'Python, surface only',
    pin: 'v2.54.0 `03b3ec474241fe3a73c4818dc6b886da28faaf91`',
    tier: FixtureTier.surfaceOnly,
    checks: [],
    countedChecks: [],
    label: null,
    adopt: false,
    regenerations: FixtureRegeneration.none,
    note: 'Check 2 is read only; no build, wire check or adopt.',
    source: namedRowSource,
  },
  {
    id: 'hypeman-go-0.21.0',
    language: FixtureLanguage.go,
    surface: 'Go v2',
    pin: 'v0.21.0 `8dd4897f39b16acbdbbfe1d72bfcd15a467719c8`',
    tier: FixtureTier.a,
    checks: allChecks,
    countedChecks: allChecks,
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.real,
    note: 'Real kernel/hypeman revisions after ebac6953 (regenerations.json) and the real lib/. Public generated/next pair.',
    source: namedRowSource,
  },
  {
    id: 'onebusaway-go-1.16.0',
    language: FixtureLanguage.go,
    surface: 'Go v1',
    pin: 'v1.16.0 `f279718bf2808d8b49ca2d25869fc4aa97094c5a`',
    tier: FixtureTier.c,
    checks: noWireChecks,
    countedChecks: [],
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.synthetic,
    note: 'Checks 1 and 2 only after the pairing probe; adopt with a reason. Branches not public at the pin: layout constructed.',
    source: namedRowSource,
  },
  {
    id: 'knock-go-1.5.0',
    language: FixtureLanguage.go,
    surface: 'Go v1',
    pin: 'v1.5.0 `4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac`',
    tier: FixtureTier.d,
    checks: [],
    countedChecks: [],
    label: null,
    adopt: false,
    regenerations: FixtureRegeneration.none,
    note: 'No spec reproduced, so no check runs; surface reference only (F23 acceptance 2, M5b). Its generated branch is unrelated history.',
    source: namedRowSource,
  },
  {
    id: 'isaacus-typescript-3c85fd30',
    language: FixtureLanguage.typescript,
    surface: 'TS',
    pin: '`3c85fd30eb6909ad0a123dbf2276191e25c9cdaf` (2026-02-05)',
    tier: FixtureTier.a,
    checks: allChecks,
    countedChecks: allChecks,
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.synthetic,
    note: `Public generated/next pair. ${newTypescriptPinNote}`,
    source: newTypescriptPinSource,
  },
  {
    id: 'hypeman-ts-22f83f9d',
    language: FixtureLanguage.typescript,
    surface: 'TS',
    pin: '`22f83f9dc277e42fbe309c3672d4c621ec8bc069` (2026-04-08)',
    tier: FixtureTier.a,
    checks: allChecks,
    countedChecks: allChecks,
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.synthetic,
    note: `Public generated/next pair. ${newTypescriptPinNote}`,
    source: newTypescriptPinSource,
  },
  {
    id: 'grid-js-sdk-f876a478',
    language: FixtureLanguage.typescript,
    surface: 'TS',
    pin: '`f876a47852a0fdfba0aee529c19a928edc37f01f` (2026-02-05)',
    tier: FixtureTier.a,
    checks: allChecks,
    countedChecks: allChecks,
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.synthetic,
    note: `Public generated/next pair; a generated commit has the pin's tree. ${newTypescriptPinNote}`,
    source: newTypescriptPinSource,
  },
  {
    id: 'honcho-python-core-9be4f056',
    language: FixtureLanguage.python,
    surface: 'Python',
    pin: '`9be4f056dd866fde6102220904de433b65211370`',
    tier: FixtureTier.a,
    checks: allChecks,
    countedChecks: allChecks,
    label: null,
    adopt: false,
    regenerations: FixtureRegeneration.synthetic,
    note: newPythonPinNote,
    source: newPythonPinSource,
  },
  {
    id: 'lumaai-python-6360134a',
    language: FixtureLanguage.python,
    surface: 'Python',
    pin: '`6360134afa6bd6b2255006eada63cec14a31c83f`',
    tier: FixtureTier.a,
    checks: allChecks,
    countedChecks: allChecks,
    label: null,
    adopt: true,
    regenerations: FixtureRegeneration.synthetic,
    note: `${lumaaiAdoptionNote} Config pinned fetch-only (its repository declares no licence).`,
    source: newPythonPinSource,
  },
];
