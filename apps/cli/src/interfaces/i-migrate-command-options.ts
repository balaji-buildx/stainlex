/**
 * The flags of `stainlex migrate`, as commander parses them (F46, F42).
 */
export interface IMigrateCommandOptions {
  /** `--out <dir>`: the directory the Markdown and the JSON report are both written to; absent to write neither. */
  out?: string;
  /** `--write`: rename the config's `targets.node` to `targets.typescript`. */
  write: boolean;
  /** `--check-export`: also check the Stainless export (F46, M7 appendix §B). */
  checkExport: boolean;
  /** `--repo <path>`, repeatable: a mirrored repository to check; needs `--check-export`. */
  repo: string[];
  /** `--config-repo <path>`: the repository the config was cloned from; needs `--check-export`. */
  configRepo?: string;
  /** `--transformed-spec <path>`: the exported transformed spec; needs `--check-export`. */
  transformedSpec?: string;
  /** `--build-record <path>`: the exported build record; needs `--check-export`. */
  buildRecord?: string;
}
