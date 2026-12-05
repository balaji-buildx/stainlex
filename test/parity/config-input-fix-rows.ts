import type { IConfigInputFixRow } from './interfaces/i-config-input-fix-row.js';

/** The fix rounds of M7 (tasks 636–639) own every row recorded here. */
const fixRoundsOwner = 'M7 fix rounds (tasks 636-639)';

/**
 * The config-input rules that match rows on a real-config pin (task 640), as fix rows. A fix round that
 * clears one removes its entry here; the spec holds each rule to exactly its recorded rows, so a
 * row that appears or goes is never silent.
 */
export const configInputFixRows: readonly IConfigInputFixRow[] = [
  {
    fixtureId: 'hypeman-ts-22f83f9d',
    ruleId: 'auth-headers',
    rows: ['member Hypeman#bearerAuth'],
    cause:
      "The generated client alone has `Hypeman#bearerAuth`: the real SDK declares the method on `BaseHypeman`, which `Hypeman` extends, so the member is not on `Hypeman` itself (task 636's client split bucket, H4). The real config gives the bearer scheme and stainlex writes it, so it is not an auth surface only a real config could give. A runtime shape row, not a config input.",
    owner: fixRoundsOwner,
  },
  {
    fixtureId: 'hypeman-ts-22f83f9d',
    ruleId: 'derived-environments',
    rows: ['member ClientOptions#environment'],
    cause:
      "The real config declares one environment (`environments: production`), and the real SDK's ClientOptions has no `environment` option, where stainlex writes one. So the rule's reading, that the real config declares no environments (UNCONFIRMED in its own reason), is not the cause here: stainlex writes an option for a single declared environment that Stainless does not. Whether Stainless leaves the option out for exactly one environment is UNCONFIRMED (one pin).",
    owner: fixRoundsOwner,
  },
  {
    fixtureId: 'hypeman-ts-22f83f9d',
    ruleId: 'api-md-name-without-component',
    rows: ['export Hypeman.InstanceLogsResponse', 'export Hypeman.Instances.InstanceLogsResponse'],
    cause:
      "api.md lists InstanceLogsResponse, the item type of `instances.logs` (APIPromise<Stream<InstanceLogsResponse>>), though no spec component names it. It is not a name only a real config's model gives: it is the inferred response of a streaming method, which stainlex writes as a binary Response instead (task 636's `Streaming inferred from text/event-stream` bucket, the recorded H5 row). A writer row, not a config input.",
    owner: fixRoundsOwner,
  },
];
