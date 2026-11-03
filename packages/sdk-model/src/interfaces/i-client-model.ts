import type { IClientOptionModel } from './i-client-option-model.js';
import type { IEnvironmentModel } from './i-environment-model.js';
import type { IMethodModel } from './i-method-model.js';
import type { IRetryPolicyModel } from './i-retry-policy-model.js';
import type { ISecuritySchemeModel } from './i-security-scheme-model.js';

/**
 * The generated client class and everything its constructor controls (F10, F12).
 */
export interface IClientModel {
  /** The class name, PascalCase: `organization.name` `acme` becomes `Acme`. */
  className: string;
  /** The prefix of the client's own environment variables, such as `ACME` in `ACME_BASE_URL`. */
  environmentVariablePrefix: string;
  /** The constructor options, in the config's source order. */
  options: readonly IClientOptionModel[];
  /**
   * The security schemes the options supply credentials for, in the order the options first name
   * them, each once. A scheme the spec does not define, or of a kind not modelled, has no entry.
   */
  securitySchemes: readonly ISecuritySchemeModel[];
  /** The environments, in the config's source order. The first is the default. */
  environments: readonly IEnvironmentModel[];
  /** The default retry policy. */
  retryPolicy: IRetryPolicyModel;
  /**
   * Whether each operation sends only the credentials its own `security` lists: on from edition
   * `2026-01-30`, unless `settings.per_endpoint_security: false` (F11 target contract 5). When off,
   * every supplied credential is sent on every request.
   */
  isPerEndpointSecurity: boolean;
  /** The default timeout of one attempt. */
  timeoutMs: number;
  /**
   * The methods that sit directly on the client, from `resources.$client.methods`, in the config's
   * source order, such as `client.health()` (F6).
   */
  methods: readonly IMethodModel[];
}
