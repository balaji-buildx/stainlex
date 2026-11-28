import { HostedServiceStatus } from '../enums/hosted-service-status.enum.js';
import type { IAdoptionHostedService } from '../interfaces/i-adoption-hosted-service.js';

/** The code `adopt` raises when `generated` moved after the freeze (precondition 1). */
export const stainlessBotActiveCode = 'Adoption/StainlessBotActive';

/** The code `adopt` raises when a generated commit has not reached the integrated branch (precondition 2). */
export const generatedNotIntegratedCode = 'Adoption/GeneratedNotIntegrated';

/** The row id of the breaking-change-detection piece, which the layout can show is already in place. */
export const breakingChangeRowId = 'H12';

/** The workflow file whose presence shows breaking-change detection is already in the repository (repo adoption §1). */
export const detectBreakingChangesWorkflow = 'detect-breaking-changes.yml';

/** The row id of the registry-trust piece, the one `adopt` can verify by comparison (M7 design §3.5). */
export const registryTrustRowId = 'H5';

/**
 * The file-name prefix and suffix of a publish workflow (`publish-npm.yml`, `publish-pypi.yml`). Only
 * the npm and PyPI names are confirmed (M7 design §3.5); the names for any other registry are
 * UNCONFIRMED, so H5 compares whatever the repository holds under this shape and says so.
 */
export const publishWorkflowPrefix = 'publish-';

/** The suffix of a publish workflow's file name; see {@link publishWorkflowPrefix}. */
export const publishWorkflowSuffix = '.yml';

/**
 * H1 to H12 of the publishing handover §1, each with the mark `adopt` gives it by default.
 *
 * @remarks
 * - **Marks.** M7 design §3.5 names H5 *verified* and H1, H8, H9, H10 and H11 *manual*. Repo
 *   adoption §6 step 3 and the publishing handover §4 settle H4 and H2 as *manual*. H3, H6 and H7
 *   are not settled by the sources, so each row says UNCONFIRMED in its own detail, and is
 *   *manual*. The design also calls H12 detection *done by adopt*, but adopt adds no such
 *   workflow, so H12 is *manual* (UNCONFIRMED) unless the layout already holds
 *   {@link detectBreakingChangesWorkflow}. H5 is *manual* until a run reads the
 *   workflow names after adoption, because *verified* needs the before and after comparison to have
 *   happened; it is *failed* when a publish workflow's name is gone.
 * - **Words.** The names and the details are the handover's own, paraphrased. The report is product
 *   output, so no row names a hosted identifier (P8).
 * - The list is the one source of the rows; the report adds nothing to it.
 */
export const hostedServiceRows: readonly IAdoptionHostedService[] = [
  {
    id: 'H1',
    name: 'Stainless GitHub App and its bot',
    status: HostedServiceStatus.manual,
    detail:
      'Use a GitHub App you own as the codegen bot, and remove the Stainless App from the repository and from every bypass list.',
  },
  {
    id: 'H2',
    name: 'Staging repositories',
    status: HostedServiceStatus.manual,
    detail:
      'None needed: stainlex writes straight to the production repository. Mirror each staging repository before access ends (publishing handover §4).',
  },
  {
    id: 'H3',
    name: 'Config repository and Studio branches',
    status: HostedServiceStatus.manual,
    detail:
      'UNCONFIRMED. Commit the config beside the spec in your API repository; config branches become ordinary git branches (publishing handover §4).',
  },
  {
    id: 'H4',
    name: 'Spec sync',
    status: HostedServiceStatus.manual,
    detail:
      'Remove the spec-upload workflows and run the stainlex CI action on spec pushes, or a scheduled workflow that polls the spec URL (repo adoption §6 step 3, publishing handover §4).',
  },
  {
    id: registryTrustRowId,
    name: 'Registry trust',
    status: HostedServiceStatus.manual,
    detail:
      'Kept as it is: compare the trusted-publisher workflow file names before and after adoption.',
  },
  {
    id: 'H6',
    name: 'Preview packages',
    status: HostedServiceStatus.manual,
    detail:
      'UNCONFIRMED. Move anyone who pinned a preview package to a released version; previews come from your own CI (publishing handover §5).',
  },
  {
    id: 'H7',
    name: 'Hosted spec for mock tests',
    status: HostedServiceStatus.manual,
    detail:
      'UNCONFIRMED. Listed for review as scaffolding drift (repo adoption §4 step 3, publishing handover §5); commit the spec into the repository so the mock script reads it.',
  },
  {
    id: 'H8',
    name: 'Docs site',
    status: HostedServiceStatus.manual,
    detail: 'Fork the docs project, regenerate its data with stainlex and host it yourself.',
  },
  {
    id: 'H9',
    name: 'Hosted MCP',
    status: HostedServiceStatus.manual,
    detail: 'Run the self-hosted Docker image or the generated Cloudflare Worker.',
  },
  {
    id: 'H10',
    name: 'Studio and build history',
    status: HostedServiceStatus.manual,
    detail: 'Use the self-hosted Studio, or `stainlex preview`.',
  },
  {
    id: 'H11',
    name: 'Stainless API key and OIDC trust',
    status: HostedServiceStatus.manual,
    detail: 'Delete them from the API repository; stainlex needs no credentials of its own.',
  },
  {
    id: 'H12',
    name: 'Breaking-change detection',
    status: HostedServiceStatus.manual,
    detail:
      'UNCONFIRMED. The design calls this done by adopt, but adopt adds no workflow: run `detect-breaking-changes` in your own CI.',
  },
];
