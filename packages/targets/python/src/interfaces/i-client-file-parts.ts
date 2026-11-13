import type { ClientAuthService } from '../services/client-auth.service.js';
import type { ClientConstructorService } from '../services/client-constructor.service.js';
import type { ClientCopyService } from '../services/client-copy.service.js';
import type { ClientHeadersService } from '../services/client-headers.service.js';
import type { ClientWrapperService } from '../services/client-wrapper.service.js';
import type { ClientEnvironmentService } from '../services/client-environment.service.js';
import type { ClientSecurityService } from '../services/client-security.service.js';
import type { PythonLayoutService } from '../services/python-layout.service.js';
import type { PythonNamingService } from '../services/python-naming.service.js';

/**
 * The services `ClientFileService` is built from.
 */
export interface IClientFileParts {
  /** Names the package. */
  pythonLayoutService: PythonLayoutService;
  /** Names a resource's async twin. */
  pythonNamingService: PythonNamingService;
  /** Writes the credentials each request carries: `auth_headers`, the query key and `_validate_headers`. */
  clientAuthService: ClientAuthService;
  /** Writes the per-endpoint selection, the OAuth2 token and its replay. */
  clientSecurityService: ClientSecurityService;
  /** Writes each client class's `__init__`. */
  clientConstructorService: ClientConstructorService;
  /** Writes the custom headers variable, the idempotency header, the omitted headers and the log names. */
  clientHeadersService: ClientHeadersService;
  /** Writes each client class's `copy` and `with_options`. */
  clientCopyService: ClientCopyService;
  /** Writes the base URL's resolution and the `ENVIRONMENTS` map. */
  clientEnvironmentService: ClientEnvironmentService;
  /** Writes the raw and streamed response wrapper classes and their client properties. */
  clientWrapperService: ClientWrapperService;
}
