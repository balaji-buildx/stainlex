import type { IEndpoint } from './i-endpoint.js';
import type { IExtensionScanTargets } from './i-extension-scan-targets.js';

/**
 * Everything an extension scan judges `Config/NotYetHonoured` severity by: which targets generate,
 * and which parts of the spec they write.
 *
 * @remarks
 * F2's Error tier is for a key that would change a generated target's output. An extension on a node
 * no generated target writes changes nothing, so it is a Note.
 */
export interface IExtensionScanContext extends IExtensionScanTargets {
  /** The endpoints a configured method is bound to: their parameters, bodies and responses are written. */
  writtenEndpoints: readonly IEndpoint[];
  /** The `$ref` of every declared model, such as `#/components/schemas/Account`. */
  writtenModelReferences: readonly string[];
  /**
   * The webhook operations a webhook-unwrap method unwraps (F17), as JSON pointers such as
   * `/webhooks/cardCreated/post`: their bodies are written as the methods' event unions.
   */
  writtenWebhookOperations: readonly string[];
  /**
   * The findings this build has raised, as `"<code> <pointer>"`, shared with the SDK model's schema
   * findings, so one key reported by both is raised once (fix round 3, N2). A lookup only.
   */
  reportedSchemaFindings: Set<string>;
}
