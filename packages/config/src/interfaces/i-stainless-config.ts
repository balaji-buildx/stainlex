import type { IClientSettingsConfig } from './i-client-settings-config.js';
import type { ICodeflowConfig } from './i-codeflow-config.js';
import type { IConstantsConfig } from './i-constants-config.js';
import type { ICustomCasingConfig } from './i-custom-casing-config.js';
import type { IDiagnosticsConfig } from './i-diagnostics-config.js';
import type { IOpenApiConfig } from './i-openapi-config.js';
import type { IOrganizationConfig } from './i-organization-config.js';
import type { IPaginationSchemeConfig } from './i-pagination-scheme-config.js';
import type { IMultipartSettingsConfig } from './i-multipart-settings-config.js';
import type { IQuerySettingsConfig } from './i-query-settings-config.js';
import type { IReadmeConfig } from './i-readme-config.js';
import type { IResourceConfig } from './i-resource-config.js';
import type { ISecuritySchemeConfig } from './i-security-scheme-config.js';
import type { ISettingsConfig } from './i-settings-config.js';
import type { IStreamingConfig } from './i-streaming-config.js';
import type { ITargetsConfig } from './i-targets-config.js';

/**
 * A validated `stainless.yml`, typed as far as M0 models it.
 *
 * @remarks
 * The schema bound to this interface allows any other key, so a real customer file always
 * validates (F2 acceptance 1). Whether such a key is documented or honoured is decided by
 * `KeyOwnershipRegistryService` and `UnhonouredKeyReportService`, never by the schema. Later
 * features extend this interface and its schema as they read more keys.
 */
export interface IStainlessConfig {
  /** Who publishes the API. */
  readonly organization: IOrganizationConfig;
  /**
   * The top-level edition, a dated opt-in to breaking generator defaults. Absent means the oldest,
   * `2025-10-08` (F3).
   */
  readonly edition?: string;
  /** Union variant names prefer the schema `title`. `false` opts out of edition `2026-02-23` (F7). */
  readonly prefer_title_over_refnames?: boolean;
  /** Named base URLs, by environment name. The first in source order is the default (F10). */
  readonly environments?: Record<string, string>;
  /** Client constructor options (F10, F11). */
  readonly client_settings?: IClientSettingsConfig;
  /** Release automation: the keys that write repository files (F34). */
  readonly codeflow?: ICodeflowConfig;
  /** The README's code examples (F34). */
  readonly readme?: IReadmeConfig;
  /** The SDK's resources, by snake_case name (F6). */
  readonly resources?: Record<string, IResourceConfig>;
  /** Endpoints, written `"<verb> <path>"`, that every SDK deliberately leaves out (F6). */
  readonly unspecified_endpoints?: readonly string[];
  /** Generator settings. */
  readonly settings?: ISettingsConfig;
  /** The SDKs to generate. */
  readonly targets?: ITargetsConfig;
  /** How arrays and nested objects are written into query strings (F19). */
  readonly query_settings?: IQuerySettingsConfig;
  /** How arrays are written into multipart bodies (F15, F19). */
  readonly multipart_settings?: IMultipartSettingsConfig;
  /** Edits applied to the spec before it is validated (F5). */
  readonly openapi?: IOpenApiConfig;
  /** The SDK-wide server-sent-event handlers (F14). */
  readonly streaming?: IStreamingConfig;
  /**
   * Per-term casing overrides, by snake_case term: the object form, or a plain string that is the
   * term's spelling (UNCONFIRMED, ruling T4a) (F7).
   */
  readonly custom_casings?: Record<string, string | ICustomCasingConfig>;
  /** Values the SDK's root package exports (F7). */
  readonly constants?: IConstantsConfig;
  /** Suppression of individual diagnostics (F4). */
  readonly diagnostics?: IDiagnosticsConfig;
  /**
   * Security scheme definitions by name, which replace or overlay the spec's (F8, F11).
   */
  readonly security_schemes?: Record<string, ISecuritySchemeConfig>;
  /**
   * The root security requirements, which replace the spec's: alternatives, each mapping scheme
   * names to scopes (F11).
   */
  readonly security?: ReadonlyArray<Readonly<Record<string, readonly string[]>>>;
  /** The page schemes paginated methods return: one scheme, or a list of named ones (F13). */
  readonly pagination?: IPaginationSchemeConfig | readonly IPaginationSchemeConfig[];
}
