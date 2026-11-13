/**
 * The words the Go surface writes fully upper-case inside an exported name: a closed list, not "any
 * acronym". `size_gb` gives `SizeGB` and `icon_url` gives `IconURL`, while `Tcp` (`HealthCheckTcp`),
 * `Io` (`DiskIoBps`), `Ms` (`DurationMs`, `MsTeams`) and `Uuid` (`MdevUuid`) stay as written
 * (go-output-observed-v1, "Naming"). Lower-case, as the SDK model's initialisms are.
 *
 * @remarks
 * The list is UNCONFIRMED in full: it comes from a grep over four repositories only. It replaces the
 * SDK model's default initialisms for Go; `custom_casings` still adds to it and removes from it.
 *
 * `json` is UNCONFIRMED. The only admissible name built from the word is knock-go's v1
 * `JsonContent` (from `json_content`; test/reference/.cache/knock-go-1.5.0-source/message.go:1045),
 * which is not upper-cased. No admissible v2 SDK shows one: hypeman-go has none, and openai-go's
 * `JSONSchema` and `ResponseFormatJSON` are inadmissible (ruling ON-50). lithic-go (v1) has none
 * either. The evidence cannot show a split by surface, so the brief's list is kept.
 */
export const goInitialisms: readonly string[] = [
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
  'mcp',
];

/**
 * The words an enum constant's value adds to `goInitialisms`: `"image/jpeg"` gives
 * `Base64ImageSourceMediaTypeImageJPEG` (go-output-observed-v1, "Naming"; A:message.go:4040@80df704).
 * Seen only in an enum value, so a property name is not given it. UNCONFIRMED beyond that one word.
 */
export const goEnumValueInitialisms: readonly string[] = ['jpeg'];
