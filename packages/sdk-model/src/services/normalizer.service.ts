import { EditionSwitch, type IResolvedEditions, type IStainlessConfig } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import { normalizerDifferences } from '../constants/normalizer-differences.constant.js';
import { NormalizerDifferenceKind } from '../enums/normalizer-difference-kind.enum.js';
import type { INormalizerFindingWording } from '../interfaces/i-normalizer-finding-wording.js';
import type { INormalizerParts } from '../interfaces/i-normalizer-parts.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISharedTypeRegistry } from '../interfaces/i-shared-type-registry.js';
import type { ISharedTypeSource } from '../interfaces/i-shared-type-source.js';

/** The resource a shared type is declared under: the models-only `$shared` file (F7). */
const sharedResourceName = '$shared';

/** The pointer segments before a component schema's name: `#/components/schemas/<name>`. */
const componentSchemaSegments = ['components', 'schemas'];

/** The first suffix a clashing shared name gets: `Address2` (UNCONFIRMED, D38). */
const firstFallbackSuffix = 2;

/** A name that can start a type: a letter, `_` or `$` first. */
const typeStartPattern = /^[A-Za-z_$]/;

/** What a V1 finding tells the user to do, for a difference only V2 fixes. */
const useV2Fix =
  'Use normalizer v2: remove settings.normalizer: v1 under an edition that switches it on.';

/**
 * Decides between normalizer V1 and V2, and applies their pinned differences (F7, D34, D42).
 *
 * @remarks
 * - V2 is on when edition `2026-05-06`'s `normalizerV2` switch is (F3): `settings.normalizer: v1`
 *   keeps V1, which a config that names no edition also gets (P9).
 * - `duplicatedInlinedTypes`: V1 writes a `$ref`'d component schema that is not a model as its own
 *   inline type at each use; V2 registers it once in `ISchemaContext.sharedTypes` and every use is a
 *   model reference to it, declared under `$shared` with the schema's name, PascalCased. V2 shares
 *   at every use, one included, as the editions reference words it ("SDK types will now always use
 *   shared references"; UNCONFIRMED for a single use, D38).
 * - `genericMetadataWins`: V1 documents a property written `anyOf`/`oneOf` of one `$ref` and
 *   `{type: null}` with the referenced schema's description, as the Anthropic 0.85.0 SDK shows;
 *   V2 keeps the property's own. Otherwise a property's own description wins under both, and a
 *   property with none takes the referenced schema's (also from that SDK).
 * - Each V1 difference that changes the output raises `Schema/NormalizerV1Difference` (Warning)
 *   at the schema it changes, once, naming V2 (D42).
 */
export class NormalizerService {
  /**
   * @param parts - the edition, pointer, reference, diagnostic, naming and union services.
   */
  constructor(private readonly parts: INormalizerParts) {}

  /**
   * Tells whether normalizer V2 is on.
   *
   * @param editions - the config's resolved editions.
   * @param config - the validated config, whose `settings.normalizer: v1` opts out.
   * @returns `true` under edition `2026-05-06` or newer without the opt-out.
   */
  isV2(editions: IResolvedEditions, config: IStainlessConfig): boolean {
    return this.parts.editionService.isSwitchOn(EditionSwitch.normalizerV2, editions, config, null);
  }

  /**
   * Finds the shared type a `$ref` is already registered as under V2.
   *
   * @param reference - the `$ref` value.
   * @param context - the schema context, whose `sharedTypes` is `null` under V1.
   * @returns the shared type's name, or `null` when it is not registered or V1 is on.
   */
  findSharedName(reference: string, context: ISchemaContext): string | null {
    return context.sharedTypes?.namesByReference.get(reference) ?? null;
  }

  /**
   * Handles one use of a `$ref`'d object schema that is not a model (`duplicatedInlinedTypes`).
   *
   * @param reference - the `$ref` value; only a component schema (`#/components/schemas/<name>`)
   *   is shared.
   * @param target - the schema the reference resolves to, which is an object with properties.
   * @param context - the schema context, with the shared types under V2.
   * @param jsonPointer - the pointer of the schema holding the `$ref`: the use.
   * @returns under V2, the shared type's name, registering it on first use; under V1, `null` after
   *   raising `Schema/NormalizerV1Difference` at the use, so it is inlined. `null` also for a
   *   reference that is not a component schema, or whose name cannot start a type.
   */
  shareReference(
    reference: string,
    target: IOpenApiSchema,
    context: ISchemaContext,
    jsonPointer: string,
  ): string | null {
    const segments = this.parts.specPointerService.parse(reference.slice('#'.length)) ?? [];
    const [section, kind, componentName, ...rest] = segments;
    const isComponentSchema =
      [section, kind].join('/') === componentSchemaSegments.join('/') && rest.length === 0;
    if (!isComponentSchema || componentName === undefined) {
      return null;
    }
    if (context.sharedTypes === null) {
      this.reportV1Difference(
        context,
        jsonPointer,
        NormalizerDifferenceKind.duplicatedInlinedTypes,
        {
          subject: `${reference} is written here as its own inline type`,
          fix: `${useV2Fix} Or declare ${componentName} as a model.`,
        },
      );
      return null;
    }
    const name = this.parts.modelNamingService.toPascalCase(componentName, context.casing);
    if (!typeStartPattern.test(name)) {
      return null;
    }
    return this.registerSharedType(
      context.sharedTypes,
      { reference, componentName, name, target, jsonPointer },
      context,
    );
  }

  /**
   * Reads the description a property is documented with (`genericMetadataWins`).
   *
   * @param node - the property's schema, as written.
   * @param context - the schema context, with the shared types under V2.
   * @param jsonPointer - the property's pointer, which locates a V1 finding.
   * @returns under V1, the referenced schema's description for a nullable reference (`anyOf` or
   *   `oneOf` of one `$ref` and `{type: null}`), raising `Schema/NormalizerV1Difference` when the
   *   property's own differs; otherwise the property's own description, else the referenced
   *   schema's, else `null`.
   */
  resolvePropertyDescription(
    node: OpenApiSchemaNode,
    context: ISchemaContext,
    jsonPointer: string,
  ): string | null {
    if (typeof node === 'boolean') {
      return null;
    }
    const reference = node.$ref ?? this.findNullableReference(node);
    return (
      this.findGenericDescription(node, reference, context, jsonPointer) ??
      node.description ??
      this.readReferencedDescription(reference, context)
    );
  }

  /**
   * The referenced schema's description where V1's `genericMetadataWins` bug puts it over the
   * property's own, raising `Schema/NormalizerV1Difference` when that changes the text; `null`
   * where the bug does not apply.
   */
  private findGenericDescription(
    schema: IOpenApiSchema,
    reference: string | null,
    context: ISchemaContext,
    jsonPointer: string,
  ): string | null {
    const referenced = this.readReferencedDescription(reference, context);
    if (!this.isGenericFirst(schema, context) || referenced === null) {
      return null;
    }
    const ownDescription = schema.description ?? null;
    if (ownDescription !== null && ownDescription !== referenced) {
      this.reportV1Difference(context, jsonPointer, NormalizerDifferenceKind.genericMetadataWins, {
        subject: `This property is documented with ${String(reference)}'s description, not its own`,
        fix: useV2Fix,
      });
    }
    return referenced;
  }

  /** The description of the schema a reference names, read without reporting it again. */
  private readReferencedDescription(
    reference: string | null,
    context: ISchemaContext,
  ): string | null {
    if (reference === null) {
      return null;
    }
    return this.parts.referenceResolverService.lookUp(context.spec, reference)?.description ?? null;
  }

  /**
   * Whether V1's `genericMetadataWins` bug applies: V1 is on and the property is a nullable
   * reference, not a plain `$ref`.
   */
  private isGenericFirst(schema: IOpenApiSchema, context: ISchemaContext): boolean {
    return context.sharedTypes === null && this.findNullableReference(schema) !== null;
  }

  /**
   * Registers a schema as a shared type under a free name, as a model to define under `$shared`.
   */
  private registerSharedType(
    registry: ISharedTypeRegistry,
    shared: ISharedTypeSource,
    context: ISchemaContext,
  ): string {
    const { reference, componentName, name, target, jsonPointer } = shared;
    const uniqueName = this.findFreeName(name, registry);
    const location = this.parts.specPointerService.locateNode(
      context.spec.positions,
      reference.slice('#'.length),
    );
    if (uniqueName !== name) {
      context.collector.add({
        code: 'Name/Collision',
        severity: DiagnosticSeverity.warning,
        message: `The shared type of ${reference} would be named ${name}, which another type already is, so it is named ${uniqueName}.`,
        location: this.parts.specPointerService.locateNode(context.spec.positions, jsonPointer),
        target: null,
        fix: `Declare ${componentName} as a model with a name of its own.`,
      });
    }
    registry.claimedTypeNames.add(uniqueName);
    registry.namesByReference.set(reference, uniqueName);
    registry.models.push({
      name: uniqueName,
      configName: componentName,
      resourceName: sharedResourceName,
      reference,
      schema: target,
      aliasTarget: null,
      paramsModelTarget: null,
      deprecation: null,
      excludedTargets: [],
      isForced: false,
      location,
    });
    return uniqueName;
  }

  /** The name itself when no declared model or claimed type has it, else the first free `<name><n>`. */
  private findFreeName(name: string, registry: ISharedTypeRegistry): string {
    const isTaken = (candidate: string): boolean =>
      registry.declaredModelNames.has(candidate) || registry.claimedTypeNames.has(candidate);
    let candidate = name;
    for (let suffix = firstFallbackSuffix; isTaken(candidate); suffix += 1) {
      candidate = `${name}${String(suffix)}`;
    }
    return candidate;
  }

  /**
   * The `$ref` of a nullable reference: an `anyOf` or `oneOf` of exactly one `$ref` and one null
   * entry; `null` for any other schema.
   */
  private findNullableReference(schema: IOpenApiSchema): string | null {
    const entries = schema.anyOf ?? schema.oneOf ?? [];
    const references = entries.flatMap((entry) =>
      typeof entry !== 'boolean' && entry.$ref !== undefined ? [entry.$ref] : [],
    );
    const nullCount = entries.filter((entry) =>
      this.parts.unionModelService.isNullSchema(entry),
    ).length;
    const [reference] = references;
    return entries.length === 2 && nullCount === 1 && reference !== undefined ? reference : null;
  }

  /** Raises `Schema/NormalizerV1Difference` once at a schema, quoting the difference's summary. */
  private reportV1Difference(
    context: ISchemaContext,
    jsonPointer: string,
    kind: NormalizerDifferenceKind,
    wording: INormalizerFindingWording,
  ): void {
    const summary = normalizerDifferences.find((difference) => difference.kind === kind)?.summary;
    this.parts.schemaDiagnosticService.report(context, {
      code: 'Schema/NormalizerV1Difference',
      severity: DiagnosticSeverity.warning,
      message: `${wording.subject}, because normalizer v1 ${summary ?? kind} (D42).`,
      jsonPointer,
      fix: wording.fix,
    });
  }
}
