import type { IRunscopeAuth } from './i-runscope-auth.js';
import type { IRunscopeClientCertificate } from './i-runscope-client-certificate.js';
import type { IRunscopeEmails } from './i-runscope-emails.js';
import type { IRunscopeIntegration } from './i-runscope-integration.js';
import type { IRunscopeRemoteAgent } from './i-runscope-remote-agent.js';

/**
 * A Runscope environment (raw 10 section 1.2, the test detail API), keys as the vendor writes them.
 *
 * @remarks
 * The gist's export has no environments, so an environment export's shape is UNCONFIRMED (raw 10 section 1.4):
 * the reader accepts an object with `initial_variables`. `script_library` is typed only by whether it is present, its shape being
 * UNCONFIRMED; it is kept on the parsed object and reported by JSON Pointer.
 */
export interface IRunscopeEnvironment {
  /** The environment id. UNCONFIRMED. */
  id?: string;
  /** The environment name. UNCONFIRMED. */
  name?: string;
  /** Variable name to value. */
  initial_variables: Record<string, string>;
  /** The environment script. */
  script?: string;
  /** Scripts run before every request. */
  pre_request_scripts?: string[];
  /** Scripts run after every response. */
  post_response_scripts?: string[];
  /** Uploaded custom script libraries. The entry shape is UNCONFIRMED (`shape:environment.script_library`). */
  script_library?: string[];
  /** Whether a failed run is retried. */
  retry_on_failure?: boolean;
  /** Whether a failed step stops the run. */
  stop_on_failure?: boolean;
  /** Whether TLS certificates are verified. */
  verify_ssl?: boolean;
  /** Whether cookies carry across steps. */
  preserve_cookies?: boolean;
  /** The shared environment this one inherits from. */
  parent_environment_id?: string;
  /** Headers added to every request, name to values. The value shape is UNCONFIRMED. */
  headers?: Record<string, string[]>;
  /** The auth applied to every request. */
  auth?: IRunscopeAuth;
  /** The client certificate. */
  client_certificate?: IRunscopeClientCertificate;
  /** The cloud regions the test runs from. */
  regions?: string[];
  /** The on-premises agents the test runs from. */
  remote_agents?: IRunscopeRemoteAgent[];
  /** Email notification settings. */
  emails?: IRunscopeEmails;
  /** Webhook URLs. The entry shape is UNCONFIRMED. */
  webhooks?: string[];
  /** Third-party integrations. */
  integrations?: IRunscopeIntegration[];
}
