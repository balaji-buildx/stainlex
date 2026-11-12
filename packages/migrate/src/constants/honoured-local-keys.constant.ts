import type { IHonouredLocalKey } from '../interfaces/i-honoured-local-key.js';

const hostedServiceKeyCode = 'Migration/HostedServiceKey';

/**
 * The keys the key map marks "honoured (local)": tied to a hosted Stainless service, read with a
 * documented local meaning (D7), each with the diagnostic its row names.
 *
 * @remarks
 * The key-ownership constant and `honouredKeys` carry no such flag, so this is the one place the
 * flag lives. `key-map-statuses.constant.spec.ts` checks it against the `key-mapping-*.md` rows,
 * codes included, so the wiki stays the source. `settings.mock_server` names a local mock command,
 * not a hosted service, so it raises `Config/MockServerSubstituted` and no hosted-service note
 * (OD-52).
 */
export const honouredLocalKeys: readonly IHonouredLocalKey[] = [
  { keyPath: 'organization.upload_spec', diagnosticCode: hostedServiceKeyCode },
  { keyPath: 'settings.mock_server', diagnosticCode: 'Config/MockServerSubstituted' },
  { keyPath: 'readme.include_stainless_attribution', diagnosticCode: hostedServiceKeyCode },
  { keyPath: 'openapi.code_samples.stainless', diagnosticCode: hostedServiceKeyCode },
  { keyPath: 'codeflow.publish_packages', diagnosticCode: hostedServiceKeyCode },
  { keyPath: 'codeflow.reviewers', diagnosticCode: hostedServiceKeyCode },
  {
    keyPath: 'targets.typescript.options.mcp_server.host.stainless',
    diagnosticCode: hostedServiceKeyCode,
  },
];
