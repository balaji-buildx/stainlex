import type { ICustomCasingModel } from '@stainlex/sdk-model';

import { GoSurface } from '../enums/go-surface.enum.js';

/**
 * The words the Go surface writes fully upper-case inside an exported name, by surface: a closed list,
 * not "any acronym". `size_gb` gives `SizeGB` and `icon_url` gives `IconURL`, while `Tcp`
 * (`HealthCheckTcp`), `Io` (`DiskIoBps`), `Ms` (`DurationMs`, `MsTeams`) and `Uuid` (`MdevUuid`) stay as
 * written (go-output-observed-v1, "Naming"). Lower-case, as the SDK model's initialisms are. The list
 * replaces the SDK model's default initialisms for Go; `custom_casings` still adds to it and removes
 * from it.
 *
 * @remarks
 * Which surface shows each word (cache paths are under `test/reference/.cache/`):
 * - `id`, `url`, `api`, `http`, `ip`: upper-case on both surfaces, no counter-example.
 * - `json`: **differs.** v2 writes `JSON` (`PartialJSON`, `InputJSONDelta`;
 *   anthropic-sdk-go-1.31.0-source/message.go:3271-3272); v1 writes `Json` (`JsonContent` from
 *   `json_content`; knock-go-1.5.0-source/message.go:1045), so the v1 list leaves it out.
 * - `gpu`, `gb`, `cpu`: seen on v2 only (hypeman-go). `pdf`, `mcp`: seen on v2 only (anthropic-sdk-go).
 *   `sms`, `html`: seen on v1 only (knock-go message.go:770-781). Each is upper-cased on both surfaces
 *   here, UNCONFIRMED on the surface that does not show it.
 * - `mb`: seen on v2 only, `MemoryMB` for `memory_mb` (H:build.go:267@8dd4897) and `FramebufferMB` for
 *   `framebuffer_mb` (H:resource.go:89@8dd4897); A, L and O name no `mb` word (task 639). It too is
 *   upper-cased on both surfaces, UNCONFIRMED on v1.
 * The list is UNCONFIRMED in full: it comes from a grep over a few repositories.
 */
export const goInitialismsBySurface: ReadonlyMap<GoSurface, readonly string[]> = new Map([
  [
    GoSurface.v1,
    ['id', 'url', 'api', 'http', 'ip', 'gpu', 'cpu', 'sms', 'pdf', 'html', 'gb', 'mb', 'mcp'],
  ],
  [
    GoSurface.v2,
    [
      'id',
      'url',
      'api',
      'http',
      'json',
      'ip',
      'gpu',
      'cpu',
      'sms',
      'pdf',
      'html',
      'gb',
      'mb',
      'mcp',
    ],
  ],
]);

/**
 * Builds the casing overrides of whole words spelled in a fixed mixed case.
 *
 * @param spellings - each lower-case word and its PascalCase spelling.
 * @returns the overrides, which change only the PascalCase spelling.
 */
const toPascalOverrides = (
  spellings: ReadonlyArray<readonly [string, string]>,
): ICustomCasingModel[] =>
  spellings.map(([word, pascal]) => ({
    word,
    snake: null,
    pascal,
    capital: null,
    camel: null,
    singular: null,
    plural: null,
  }));

/**
 * The words any exported name spells in a fixed mixed case, by surface: `cpus` is `CPUs`
 * (`BuildNewParams.CPUs` for `cpus`, H:build.go:253@8dd4897), while `vcpus` stays one word, `Vcpus`
 * (H:instance.go:715, 903@8dd4897). Seen on v2 only (hypeman-go; A, L and O name no `cpus` word) and
 * written on both surfaces, UNCONFIRMED on v1, as `goInitialismsBySurface`'s v2-only words are. A
 * closed word list, not a plural-initialism rule: the plural `ids` rule (`pluralIdsWordPattern`) still
 * leaves a bare `ids` as `Ids`, which no pin shows otherwise.
 */
export const goCasingOverridesBySurface: ReadonlyMap<GoSurface, readonly ICustomCasingModel[]> =
  new Map([
    [GoSurface.v1, toPascalOverrides([['cpus', 'CPUs']])],
    [GoSurface.v2, toPascalOverrides([['cpus', 'CPUs']])],
  ]);

/**
 * The words an enum constant's value adds to `goInitialismsBySurface`, by surface.
 *
 * @remarks
 * - Both surfaces: `jpeg` (`Base64ImageSourceMediaTypeImageJPEG`, A:message.go:128@80df704).
 * - v2 only, each seen upper-case in an enum constant of anthropic-sdk-go 1.31.0 (A, @80df704) or
 *   hypeman-go 0.21.0 (H, @8dd4897) (census: `test/go-enum-constant-census.json`): `png`, `gif`
 *   (`...ImagePNG`, `...ImageGIF`, A:message.go:129-130), `https` (`HealthCheckHTTPSchemeHTTPS`,
 *   H:instance.go:566) and `ttl` (`AnthropicBetaExtendedCacheTTL2025_04_11`, A:beta.go:58). Not on v1,
 *   whose census (lithic-go) writes `...IgnoredTtlExpiry`.
 * Seen only in an enum value, so a property name is not given them. UNCONFIRMED beyond these words; the
 * list is every word the census shows, not "any acronym".
 */
export const goEnumValueInitialismsBySurface: ReadonlyMap<GoSurface, readonly string[]> = new Map([
  [GoSurface.v1, ['jpeg']],
  [GoSurface.v2, ['jpeg', 'png', 'gif', 'https', 'ttl']],
]);

/**
 * The words an enum constant's value spells in a fixed mixed case, which no initialism rule gives, v2
 * only: `pdfs` is `PDFs` (`AnthropicBetaPDFs2024_09_25`, A:beta.go:48@80df704) and `webp` is `WebP`
 * (`Base64ImageSourceMediaTypeImageWebP`, A:message.go:131@80df704). Each rests on one A constant and is
 * UNCONFIRMED as a rule: a plural initialism is not generalised from `pdfs`.
 */
export const goEnumValueCasingOverridesBySurface: ReadonlyMap<
  GoSurface,
  readonly ICustomCasingModel[]
> = new Map([
  [GoSurface.v1, []],
  [
    GoSurface.v2,
    toPascalOverrides([
      ['pdfs', 'PDFs'],
      ['webp', 'WebP'],
    ]),
  ],
]);
