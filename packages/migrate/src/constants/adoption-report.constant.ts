import { HostedServiceStatus } from '../enums/hosted-service-status.enum.js';
import type { IAdoptionHostedService } from '../interfaces/i-adoption-hosted-service.js';

/** The code `adopt` raises when `generated` moved after the freeze (precondition 1). */
export const stainlessBotActiveCode = 'Adoption/StainlessBotActive';

/** The code `adopt` raises when a generated commit has not reached the integrated branch (precondition 2). */
export const generatedNotIntegratedCode = 'Adoption/GeneratedNotIntegrated';

/** The row id of the registry-trust piece, the one `adopt` can verify by comparison (M7 design §3.5). */
export const registryTrustRowId = 'H5';

/**
 * H1 to H12 of the publishing handover §1, each with the mark `adopt` gives it by default.
 *
 * @remarks
 * - **Marks.** M7 design §3.5 names H12 detection and the workflows *done by adopt*, H5 *verified*
 *   and H1, H8, H9, H10 and H11 *manual*. H7 is *done by adopt* because the publishing handover §5
 *   makes its change part of the scaffolding drift adoption reviews once. H2, H3, H4 and H6 are
 *   not named by the design and adoption does nothing for them, so they are *manual*: UNCONFIRMED.
 *   H5 is *manual* until a run reports it in `verifiedHostedServiceIds`, because a mark of
 *   *verified* needs the comparison to have happened.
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
      'None needed: stainlex writes straight to the production repository. Mirror each staging repository before access ends.',
  },
  {
    id: 'H3',
    name: 'Config repository and Studio branches',
    status: HostedServiceStatus.manual,
    detail:
      'Commit the config beside the spec in your API repository; config branches become ordinary git branches.',
  },
  {
    id: 'H4',
    name: 'Spec sync',
    status: HostedServiceStatus.manual,
    detail:
      'Run the stainlex CI action on spec pushes, or a scheduled workflow that polls the spec URL.',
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
      'Move anyone who pinned a preview package to a released version; previews come from your own CI.',
  },
  {
    id: 'H7',
    name: 'Hosted spec for mock tests',
    status: HostedServiceStatus.doneByAdopt,
    detail:
      'The spec is committed into the repository and the mock script reads it: part of the scaffolding drift listed above for review.',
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
    status: HostedServiceStatus.doneByAdopt,
    detail: 'Run `detect-breaking-changes` in your own CI.',
  },
];
