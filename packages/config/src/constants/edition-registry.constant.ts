import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { EditionSwitch } from '../enums/edition-switch.enum.js';
import type { IEditionDefinition } from '../interfaces/i-edition-definition.js';
import type { IEditionSwitchDefinition } from '../interfaces/i-edition-switch-definition.js';

/** The `scope` of an edition written at the top of `stainless.yml`, as opposed to a target name. */
export const topLevelEditionScope = 'topLevel';

/**
 * What each edition switch changes and which features honour it, keyed by the switch so no switch
 * can be left out (F3's registry table, "Owner" column; rulings G11, G43, G49 and G51).
 *
 * @remarks
 * - No M0 feature honours a switch, so every switch that is on raises `Config/NotYetHonoured`
 *   naming its features (`EditionService.reportUnhonouredSwitches`), rather than building output
 *   that silently ignores the edition.
 * - Every switch is an Error, by F2's tier rule (G49): each would change the output of a target
 *   stainlex is generating, so building without it is output that silently diverges (P2). A config
 *   on a recent edition fails `build` until each switch is opted out or honoured.
 * - A switch whose target is not generated (skipped, or not shipped), or a top-level switch when no
 *   target is generated, changes no output and is reported as a Note instead (G51).
 */
export const editionSwitchDefinitions: Readonly<Record<EditionSwitch, IEditionSwitchDefinition>> = {
  [EditionSwitch.perEndpointSecurity]: {
    behaviour: 'Per-endpoint security',
    features: 'F11',
    severity: DiagnosticSeverity.error,
  },
  [EditionSwitch.unionVariantNameFromTitle]: {
    behaviour: 'Union variant names that prefer the schema title',
    features: 'F7',
    severity: DiagnosticSeverity.error,
  },
  [EditionSwitch.normalizerV2]: {
    behaviour: 'The V2 normalizer',
    features: 'F7',
    severity: DiagnosticSeverity.error,
  },
  [EditionSwitch.typescriptPnpm]: {
    behaviour: 'pnpm as the default package manager',
    features: 'F21',
    severity: DiagnosticSeverity.error,
  },
};

/**
 * Every edition stainlex knows, as one table: the edition, the behaviours it switches on, and the
 * key that opts out of them (F3).
 *
 * @remarks
 * - A new edition is one new row, here and nowhere else (P9). Features read a switch through
 *   `EditionService.isSwitchOn` and never compare dates, so no other file changes.
 * - Rows of one scope are listed **oldest first**. `EditionService` takes an edition's age from its
 *   position, so an edition includes every switch of the rows above it in the same scope. The
 *   first row of a scope is what a missing edition resolves to: the oldest, never the newest, so a
 *   project that never wrote an edition keeps the behaviour it was generated with.
 * - Source: F3's registry table, which cites Stainless's editions reference (S10), TypeScript (S17)
 *   and Python (S16) pages.
 * - `typescript.2025-10-10` lists `yarn` and `npm` as opt-out values: the switch is "pnpm is the
 *   default package manager", and naming any other manager means the default is not in use.
 * - `python.2025-11-20` switches on the Rye to uv change, but no feature reads it yet, so it has no
 *   `EditionSwitch`. The row is kept so that the edition is known and its opt-out documented.
 * - Editions of targets with no row here (Go, Java and so on) are not yet recorded as verified (F3
 *   "Other target editions").
 */
export const editionRegistry: readonly IEditionDefinition[] = [
  {
    edition: '2025-10-08',
    scope: topLevelEditionScope,
    switchesOn: [],
    optOutKeyPath: null,
    optOutValues: [],
  },
  {
    edition: '2025-10-10',
    scope: topLevelEditionScope,
    switchesOn: [],
    optOutKeyPath: null,
    optOutValues: [],
  },
  {
    edition: '2026-01-30',
    scope: topLevelEditionScope,
    switchesOn: [EditionSwitch.perEndpointSecurity],
    optOutKeyPath: 'settings.per_endpoint_security',
    optOutValues: [false],
  },
  {
    edition: '2026-02-23',
    scope: topLevelEditionScope,
    switchesOn: [EditionSwitch.unionVariantNameFromTitle],
    optOutKeyPath: 'prefer_title_over_refnames',
    optOutValues: [false],
  },
  {
    edition: '2026-05-06',
    scope: topLevelEditionScope,
    switchesOn: [EditionSwitch.normalizerV2],
    optOutKeyPath: 'settings.normalizer',
    optOutValues: ['v1'],
  },
  {
    edition: 'typescript.2025-10-08',
    scope: 'typescript',
    switchesOn: [],
    optOutKeyPath: null,
    optOutValues: [],
  },
  {
    edition: 'typescript.2025-10-10',
    scope: 'typescript',
    switchesOn: [EditionSwitch.typescriptPnpm],
    optOutKeyPath: 'targets.typescript.options.package_manager',
    optOutValues: ['yarn', 'npm'],
  },
  {
    edition: 'python.2025-10-08',
    scope: 'python',
    switchesOn: [],
    optOutKeyPath: null,
    optOutValues: [],
  },
  {
    edition: 'python.2025-11-20',
    scope: 'python',
    switchesOn: [],
    optOutKeyPath: 'targets.python.options.use_uv',
    optOutValues: [false],
  },
];
