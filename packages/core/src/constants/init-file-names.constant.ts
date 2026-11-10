/** The config `init` writes when the directory has none. */
export const initConfigFileName = 'stainlex.yml';

/**
 * The file `init` writes beside a config that already exists, so it never replaces it. Discovery
 * does not search for this name, so the file changes nothing until the user renames or points to it.
 */
export const initAlongsideConfigFileName = 'stainlex.init.yml';

/**
 * The directory the workspace file's `targets.<name>.output_path` entries sit in, written
 * `sdks/<target>` as the missing-output-path message suggests (stainlex's own choice; Stainless
 * documents no default).
 */
export const initOutputDirectory = 'sdks';
