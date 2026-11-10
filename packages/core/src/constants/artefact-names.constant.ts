import { ArtefactKind } from '@stainlex/writer-kit';

/**
 * How the `Unsupported/BehaviourNotWritten` Warning names each artefact a target does not write
 * (ruling ON-25). A `Record` over the enum, so a new artefact without a name does not compile.
 */
export const artefactNames: Readonly<Record<ArtefactKind, string>> = {
  [ArtefactKind.readme]: 'README.md',
  [ArtefactKind.apiMd]: 'api.md',
  [ArtefactKind.organisationFiles]: 'CONTRIBUTING.md, SECURITY.md or CODEOWNERS',
  [ArtefactKind.migrationGuide]: 'MIGRATION.md',
  [ArtefactKind.license]: 'LICENSE',
  [ArtefactKind.stats]: '.stats.yml',
  [ArtefactKind.breakingChangeWorkflow]: 'the detect-breaking-changes workflow and script',
  [ArtefactKind.mockSpec]: 'scripts/mock-spec.json',
};
