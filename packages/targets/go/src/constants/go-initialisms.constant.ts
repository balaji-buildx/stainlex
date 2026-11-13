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
 * The list is UNCONFIRMED in full: it comes from a grep over a few repositories.
 */
export const goInitialismsBySurface: ReadonlyMap<GoSurface, readonly string[]> = new Map([
  [
    GoSurface.v1,
    ['id', 'url', 'api', 'http', 'ip', 'gpu', 'cpu', 'sms', 'pdf', 'html', 'gb', 'mcp'],
  ],
  [
    GoSurface.v2,
    ['id', 'url', 'api', 'http', 'json', 'ip', 'gpu', 'cpu', 'sms', 'pdf', 'html', 'gb', 'mcp'],
  ],
]);

/**
 * The words an enum constant's value adds to `goInitialismsBySurface`: `"image/jpeg"` gives
 * `Base64ImageSourceMediaTypeImageJPEG` (go-output-observed-v1, "Naming"; v2,
 * anthropic-sdk-go-1.31.0-source/message.go:128). Seen only in an enum value, on v2 only, so a property
 * name is not given it. UNCONFIRMED beyond that one word and on v1.
 */
export const goEnumValueInitialisms: readonly string[] = ['jpeg'];
