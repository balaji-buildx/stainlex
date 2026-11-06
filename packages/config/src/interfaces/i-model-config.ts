/**
 * The object form of a `resources.<r>.models.<name>` entry (F7).
 */
export interface IModelConfig {
  /** `model` when absent; `alias` re-exports the model `to` names under a second name. */
  readonly type?: 'model' | 'alias';
  /** The schema the model binds to: a reference, a bare name or a JSONPath query. */
  readonly openapi_uri?: string;
  /**
   * Schemas that render as this model although they are not `$ref`s to its schema: each a reference
   * or a bare schema name (UNCONFIRMED forms); a JSONPath or JMESPath query is not honoured yet.
   */
  readonly deduplicate?: readonly string[];
  /** Generates the model even when no endpoint uses it. */
  readonly force_generation?: boolean;
  /** Generates the params form even when no endpoint uses it. */
  readonly force_params_generation?: boolean;
  /** The `<resource>.<model>` that is the params form of this model. */
  readonly param_model?: string;
  /** The target of an alias, as `<resource>.<model>`. */
  readonly to?: string;
  /** The deprecation message, or a map of messages by language. */
  readonly deprecated?: string | Readonly<Record<string, string>>;
  /** `true` skips the model in every SDK; a list skips it in those languages only. */
  readonly skip?: boolean | readonly string[];
  /** Generates the model only in these languages. */
  readonly only?: readonly string[];
}
