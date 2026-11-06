import type { IDeprecatedKey } from '../interfaces/i-deprecated-key.js';

/** The Stainless config schema capture that flags both renames as deprecated ([S] in the config reference). */
const stainlessSchemaCapture =
  'https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json';

/**
 * The keys Stainless's own schema flags as deprecated, with their replacements.
 *
 * @remarks
 * Exactly the two renames the config reference marks [S]. A deprecated key raises
 * `Config/Deprecated` naming the replacement, and both spellings are read, the new one winning.
 * Other deprecated keys in the reference (`enable_get_agentic_help_tool`, `host.stainless`,
 * `pypi.package_name`) are removals or have their own diagnostics, so they are not renames.
 */
export const deprecatedKeys: readonly IDeprecatedKey[] = [
  {
    keyPath: 'openapi.transformations',
    replacement: 'openapi.transforms',
    source: stainlessSchemaCapture,
  },
  {
    keyPath: 'settings.disable_tests',
    replacement: 'settings.disable_mock_tests',
    source: stainlessSchemaCapture,
  },
];
