import type { ClientAuthService } from '../services/client-auth.service.js';
import type { ClientEnvironmentService } from '../services/client-environment.service.js';
import type { ClientSecurityService } from '../services/client-security.service.js';

/**
 * The client writers the scope check and `ClientFileService` share, so a client is refused by the
 * code that would write it.
 */
export interface IClientServices {
  /** Writes the base URL's resolution and the `ENVIRONMENTS` map. */
  clientEnvironmentService: ClientEnvironmentService;
  /** Writes the credentials each request carries. */
  clientAuthService: ClientAuthService;
  /** Writes the per-endpoint selection, the OAuth2 token and its replay. */
  clientSecurityService: ClientSecurityService;
}
