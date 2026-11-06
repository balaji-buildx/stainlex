import type { IDeprecationModel } from './i-deprecation-model.js';
import type { IMethodModel } from './i-method-model.js';
import type { IWebSocketMethodModel } from './i-web-socket-method-model.js';
import type { IWebhookUnwrapMethodModel } from './i-webhook-unwrap-method-model.js';

/**
 * One resource of the SDK, such as `client.accounts` or the sub-resource `client.accounts.cards`
 * (F6).
 */
export interface IResourceModel {
  /** The snake_case name from the config, for example `accounts`. A target writer cases it. */
  name: string;
  /** The resource's docstring, from `description`, or `null` when it has none. */
  description: string | null;
  /** The methods, in the config's source order. */
  methods: readonly IMethodModel[];
  /**
   * Its one WebSocket method (`type: websocket`, F14), or `null` when it declares none or none could
   * be built. A writer leaves it out for the targets in its `excludedTargets`.
   */
  webSocketMethod: IWebSocketMethodModel | null;
  /** Nested resources, in the config's source order, nested to any depth. */
  subresources: readonly IResourceModel[];
  /**
   * The targets that do not generate this resource, in the config reference's language order,
   * `node` read as `typescript`: from its own `skip` and `only` (`skip` wins when both are set) and
   * every ancestor's, so a writer never walks up the tree. A writer leaves an excluded resource out,
   * with its methods and sub-resources.
   */
  excludedTargets: readonly string[];
  /** Its deprecation, from `deprecated`, or `null` when it is not deprecated. */
  deprecation: IDeprecationModel | null;
  /**
   * `custom: true`: the resource is handed to custom code and the generator writes no
   * implementation for it (F6, F37).
   */
  isCustom: boolean;
  /**
   * The `type: webhook_unwrap` methods (F17), in the config's source order. A method left out with
   * an Error (no `webhooks`, a missing operation, a body that is not JSON) is not listed.
   */
  webhookUnwrapMethods: readonly IWebhookUnwrapMethodModel[];
}
