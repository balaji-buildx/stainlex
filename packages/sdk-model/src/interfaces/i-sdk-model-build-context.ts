import type { IConfigDocument, IStainlessConfig } from '@stainlex/config';

import type { IConfigKeyOrder } from './i-config-key-order.js';
import type { IEndpoint } from './i-endpoint.js';
import type { IMethodDeclaration } from './i-method-declaration.js';
import type { IQuerySettingsModel } from './i-query-settings-model.js';
import type { ISchemaContext } from './i-schema-context.js';

/**
 * The resolved inputs one SDK-model build shares between its steps.
 */
export interface ISdkModelBuildContext extends ISchemaContext {
  /** The loaded config document, for the positions of config findings. */
  configDocument: IConfigDocument;
  /** The validated config, for typed values looked up by name. */
  config: IStainlessConfig;
  /** The config's key order, which every collection of the SDK model follows. */
  keyOrder: IConfigKeyOrder;
  /**
   * Every spec endpoint, keyed by its `"<verb> <path>"` shorthand.
   *
   * @remarks
   * A lookup only, never iterated (P3).
   */
  endpointsByKey: ReadonlyMap<string, IEndpoint>;
  /**
   * The type names of the declared models that are not aliases, keyed by their dotted link
   * (`<resource>.<model>`, `ModelNamingService.formatModelLink`): what a `stream_event_model`
   * names (F14).
   *
   * @remarks
   * A lookup only, never iterated (P3).
   */
  modelNamesByLink: ReadonlyMap<string, string>;
  /** Every declared model's type name: an inferred name among them is a clash (F7). */
  declaredModelNames: ReadonlySet<string>;
  /**
   * The inferred type names claimed so far in this build, which a later one must differ from (F7).
   *
   * @remarks
   * Mutated by `MethodTypeNamingService`, in the config's method order, so the outcome is
   * deterministic; a lookup only, never iterated (P3).
   */
  claimedTypeNames: Set<string>;
  /**
   * The inferred method type names claimed so far in each resource family, keyed by the family's
   * parent resource's dotted path (`beta.messages`), with `''` for the root family of the client's
   * own methods and the top-level resources (`ModelNamingService.resolveTypeNameFamilies`): an
   * inferred method type name must be free in its method's two families, not SDK-wide (F7, M5c).
   *
   * @remarks
   * Mutated by `MethodTypeNamingService`, in the config's method order, beside
   * `claimedTypeNames`, which stays the SDK-wide union; a lookup only, never iterated (P3).
   */
  claimedTypeNamesByFamily: Map<string, Set<string>>;
  /**
   * The `"<verb> <path>"` of each endpoint a configured method was left out for after a finding at
   * its spec (`Method/InvalidBinaryUpload`, F15), so it is not also reported as not configured.
   *
   * @remarks
   * Mutated by `MethodBindingService`; a lookup only, never iterated (P3).
   */
  leftOutEndpointKeys: Set<string>;
  /**
   * The methods operations declare with `x-stainless-method`, in spec order, already checked
   * against the config (F8): each is mapped after its resource's configured methods.
   */
  specMethodDeclarations: readonly IMethodDeclaration[];
  /**
   * How the SDK encodes its query strings, resolved once per build: what a parameter's `style` and
   * its bracketed name are checked against (F19).
   */
  querySettings: IQuerySettingsModel;
  /**
   * The headers the client sends through an auth scheme a client option binds, keyed by endpoint
   * key and resolved once per build (`SecuritySchemeSourceService.mapClientAuthHeaderNames`): a
   * header parameter of such a name is client-managed on that endpoint (OD-59 follow-up, OM-9).
   *
   * @remarks
   * A lookup only, never iterated (P3).
   */
  clientAuthHeaderNamesByEndpoint: ReadonlyMap<string, readonly string[]>;
}
