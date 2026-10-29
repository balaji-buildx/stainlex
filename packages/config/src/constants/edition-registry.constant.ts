import { EditionSwitch } from '../enums/edition-switch.enum.js';
import type { IEditionDefinition } from '../interfaces/i-edition-definition.js';

/** The `scope` of an edition written at the top of `stainless.yml`, as opposed to a target name. */
export const topLevelEditionScope = 'topLevel';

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
