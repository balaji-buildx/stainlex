/**
 * The keys the key map marks "honoured (local)": tied to a hosted Stainless service, read with a
 * documented local meaning (D7). Each raises `Migration/HostedServiceKey`.
 *
 * @remarks
 * The key-ownership constant and `honouredKeys` carry no such flag, so this is the one place the
 * flag lives. `key-map-statuses.constant.spec.ts` checks it against the `key-mapping-*.md` rows,
 * so the wiki stays the source.
 */
export const honouredLocalKeys: readonly string[] = [
  'organization.upload_spec',
  'settings.mock_server',
  'readme.include_stainless_attribution',
  'openapi.code_samples.stainless',
  'codeflow.publish_packages',
  'codeflow.reviewers',
  'targets.typescript.options.mcp_server.host.stainless',
];
