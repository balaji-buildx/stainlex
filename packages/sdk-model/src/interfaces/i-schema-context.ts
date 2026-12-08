import type { SchemaDirection } from '../enums/schema-direction.enum.js';
import type { ICasingModel } from './i-casing-model.js';
import type { INamingOverrideCarrier } from './i-naming-override-carrier.js';
import type { ISharedTypeRegistry } from './i-shared-type-registry.js';
import type { ISpecContext } from './i-spec-context.js';

/**
 * The resolved inputs that turning a spec schema into a type reference needs.
 */
export interface ISchemaContext extends ISpecContext {
  /**
   * The declared models' type names, keyed by canonical reference (`#/components/schemas/Account`).
   *
   * @remarks
   * A lookup only, never iterated, so its insertion order cannot reach the output (P3).
   */
  modelNamesByReference: ReadonlyMap<string, string>;
  /**
   * The declared models' type names, keyed by the JSON pointer of each schema their `deduplicate`
   * lists (`/paths/~1accounts/get/responses/200/content/application~1json/schema`), so a listed
   * schema written inline is the model too. A model's own schema is not keyed here: it covers only
   * the `$ref`s to it (erratum 33-R3(1)).
   *
   * @remarks
   * A lookup only, never iterated, so its insertion order cannot reach the output (P3).
   */
  modelNamesByDuplicatePointer: ReadonlyMap<string, string>;
  /**
   * The references, as written, of the nullable component schemas used only as object properties
   * (`listPropertyOnlyNullableReferences`): each such model is declared without `null`, and each
   * property that uses it takes the `null` (parity round 5).
   *
   * @remarks
   * A lookup only, never iterated, so its insertion order cannot reach the output (P3).
   */
  propertyOnlyNullableReferences: ReadonlySet<string>;
  /**
   * Whether a union variant's `title` names it before its ref name: edition `2026-02-23`'s
   * `unionVariantNameFromTitle` switch, after `prefer_title_over_refnames` (F3, F7).
   */
  isVariantTitleFirst: boolean;
  /**
   * The JSON pointer of the declared model whose definition is being built, or `null` outside a
   * model definition: the schema there is the model itself, whose `x-stainless-naming` the model
   * carries rather than its type.
   */
  ownModelPointer: string | null;
  /**
   * Which side of the wire the schema is typed for: a request body leaves out its `readOnly`
   * properties, a response its `writeOnly` ones, at every depth (F19, ruling F-d); `null` for a
   * declared model, which serves both and keeps every property.
   */
  direction: SchemaDirection | null;
  /**
   * Whether the schema is a `multipart/form-data` request body's, where a string with
   * `format: binary` or `contentMediaType` is a file (F15); `false` everywhere else.
   */
  isMultipartBody: boolean;
  /** The SDK's casing, which every type name the walk infers is cased with (F7). */
  casing: ICasingModel;
  /**
   * The type names the generated writers name unqualified in members (`ISdkModelSource`), which a
   * nested type is never named (F7).
   */
  reservedTypeNames: readonly string[];
  /**
   * The enabled targets that have a writer (`IExtensionScanTargets.generatedTargets`): an
   * `x-stainless-naming` override for one of them that nothing carries would change generated
   * output, so it is an Error rather than a Note (F7).
   */
  generatedTargets: readonly string[];
  /**
   * The schemas normalizer V2 shares as one type each, or `null` under normalizer V1, which inlines
   * them at each use and warns (edition `2026-05-06`'s `normalizerV2` switch, after
   * `settings.normalizer`; F3, F7, D34, D42).
   */
  sharedTypes: ISharedTypeRegistry | null;
  /**
   * Where each schema's `x-stainless-naming` has been carried, by the schema's JSON pointer, so a
   * union normalizer V1 merges away is reported only when no direct use carries its overrides,
   * whichever the build reaches first (F7).
   *
   * @remarks
   * Mutated as the build walks, in the config's source order, and read once at the build's end
   * (`NamingOverrideExtensionService.reportUncarriedMergedOverrides`); never iterated into output
   * order (P3), because the findings it yields are sorted by the collector.
   */
  namingOverrideCarriers: Map<string, INamingOverrideCarrier>;
}
