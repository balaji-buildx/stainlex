/**
 * The files beside an SDK's source that the artefacts package writes, each written for a target only
 * when its language profile provides it (`ILanguageProfile.artefactSupport`). Unconfirmed name.
 */
export enum ArtefactKind {
  /** `README.md` (F34). */
  readme = 'readme',
  /** `api.md` (F34). */
  apiMd = 'apiMd',
  /** `CONTRIBUTING.md`, `SECURITY.md` and `CODEOWNERS` (F34). */
  organisationFiles = 'organisationFiles',
  /** `MIGRATION.md`, written when `node_migration` is set (F34). */
  migrationGuide = 'migrationGuide',
  /** `LICENSE`, from `settings.license` (F34). Its text does not depend on the target's language. */
  license = 'license',
  /** `.stats.yml` (F34). Its keys do not depend on the target's language. */
  stats = 'stats',
  /**
   * The `detect-breaking-changes` CI workflow and its script, written when
   * `codeflow.detect_breaking_changes` is on (F41). The service picks the language's own check.
   */
  breakingChangeWorkflow = 'breakingChangeWorkflow',
  /** `scripts/mock-spec.json`, the spec the SDK's mock server serves (F35). */
  mockSpec = 'mockSpec',
}
