import type { IGoOptionsModel } from '@stainlex/sdk-model';

/**
 * The `enable_v2` value a `code_style` contradicts, for the two styles that name a surface:
 * `v1` contradicts `enable_v2: true`, and `v2` contradicts an explicit `enable_v2: false`.
 *
 * @remarks
 * The config reference states what `enable_v2` does (it turns on the V2 generator, default `false`)
 * and gives `code_style` no effect at all ("Undocumented; its meaning is UNCONFIRMED",
 * config-reference-targets.md, retrieved 2026-11-10). So this is a literal reading of the two
 * names, not a documented rule, and `code_style` alone never selects a surface. `v2_migration`
 * names no surface and is refused as a shape instead (`GoSurfaceSelectionService`).
 */
export const enableV2ContradictedByCodeStyle: ReadonlyMap<
  NonNullable<IGoOptionsModel['codeStyle']>,
  boolean
> = new Map([
  ['v1', true],
  ['v2', false],
]);
