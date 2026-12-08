import { type IUnionVariantModel, TypeReferenceKind } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { goV1SharedUnionTypes } from '../constants/go-v1-shared-union-types.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoV1SharedUnionType } from '../interfaces/i-go-v1-shared-union-type.js';
import type { IGoV1Union } from '../interfaces/i-go-v1-union.js';
import type { GoSourceService } from './go-source.service.js';

/** The `shared` package's file of primitive union variants (K:shared/union.go@4b86a0d, L:shared/union.go@008aeaf). */
const sharedUnionFilePath = 'shared/union.go';

/**
 * Writes the v1 union interfaces, their registrations, the marker methods of the declared models
 * that satisfy them, and `shared/union.go`.
 *
 * @remarks
 * - **A response union** (L:card.go:967-988@008aeaf): the doc comment is the schema's description,
 *   a blank line, then "Union satisfied by [A], [B] or [C]."; the interface holds one exported
 *   marker, `Implements<Union>()`; an `init()` registers it with `apijson.RegisterUnion` under an
 *   empty discriminator, one `apijson.UnionVariant` per variant in spec order, `gjson.JSON` and
 *   `reflect.TypeOf(Model{})` for a model.
 * - **A union model's params form** (L:authrulev2.go:4554-4560@008aeaf): "Satisfied by [A], [B]."
 *   and the `…UnionParam` marker, with no registration.
 * - **A model variant** carries the marker after its own methods
 *   (L:card.go:913@008aeaf).
 * - **`shared/union.go`** declares each primitive's type, then one marker per union it satisfies,
 *   the bodies aligned (L:shared/union.go:14-18@008aeaf). The markers follow the SDK model's order,
 *   a union model's params form before its response form, as both K and L list them
 *   (K:shared/union.go:7-8@4b86a0d, L:shared/union.go:16-17@008aeaf); the order beyond that is
 *   UNCONFIRMED.
 */
export class V1UnionService {
  /**
   * @param goSourceService - wraps comments and aligns columns as gofmt does.
   */
  constructor(private readonly goSourceService: GoSourceService) {}

  /**
   * Writes one union's interface, and a response union's registration.
   *
   * @param union - the union.
   * @returns the declarations, without a trailing newline.
   */
  renderUnion(union: IGoV1Union): string {
    const satisfiedBy = this.listVariantNames(union.variants);
    const sentence = union.isParam
      ? `Satisfied by ${satisfiedBy.join(', ')}.`
      : `Union satisfied by ${this.joinWithOr(satisfiedBy)}.`;
    const docText = union.description === null ? sentence : `${union.description}\n\n${sentence}`;
    const lines = [
      ...this.goSourceService.wrapComment(docText, ''),
      `type ${union.name} interface {`,
      `\tImplements${union.name}()`,
      '}',
    ];
    return union.isParam
      ? lines.join('\n')
      : [...lines, '', ...this.renderRegistration(union)].join('\n');
  }

  /**
   * Writes the marker a declared model carries for a union it satisfies.
   *
   * @param modelName - the model's type name.
   * @param unionName - the union's interface name.
   * @returns the method, on one line.
   */
  renderModelMarker(modelName: string, unionName: string): string {
    return `func (r ${modelName}) Implements${unionName}() {}`;
  }

  /**
   * Writes `shared/union.go`: each primitive's type that some union has as a variant, and its
   * markers.
   *
   * @param unions - every union the SDK declares, in model order.
   * @param context - the SDK, for its header.
   * @returns the file, or `null` when no union has a primitive variant.
   */
  buildSharedUnionFile(unions: readonly IGoV1Union[], context: IGoSdkContext): IOutputFile | null {
    const blocks = [...goV1SharedUnionTypes.entries()].flatMap(([primitive, sharedType]) => {
      const satisfied = unions.filter(({ variants }) =>
        variants.some(
          ({ type }) => type.kind === TypeReferenceKind.primitive && type.primitive === primitive,
        ),
      );
      return satisfied.length === 0 ? [] : [this.renderSharedType(sharedType, satisfied)];
    });
    if (blocks.length === 0) {
      return null;
    }
    return {
      path: sharedUnionFilePath,
      content: `${context.header}package shared\n\n${blocks.join('\n\n')}\n`,
    };
  }

  /** One primitive's type and its aligned markers (L:shared/union.go:14-18@008aeaf). */
  private renderSharedType(
    sharedType: IGoV1SharedUnionType,
    unions: readonly IGoV1Union[],
  ): string {
    const markers = this.goSourceService.alignColumns(
      unions.map(({ name }) => [`func (${sharedType.name}) Implements${name}()`, '{}']),
      '',
    );
    return [`type ${sharedType.name} ${sharedType.underlyingType}`, '', ...markers].join('\n');
  }

  /** The `init()` that registers a response union (L:card.go:975-988@008aeaf). */
  private renderRegistration(union: IGoV1Union): string[] {
    return [
      'func init() {',
      '\tapijson.RegisterUnion(',
      `\t\treflect.TypeOf((*${union.name})(nil)).Elem(),`,
      '\t\t"",',
      ...union.variants.flatMap((variant) => this.renderVariantEntries(variant)),
      '\t)',
      '}',
    ];
  }

  /** One `apijson.UnionVariant` per type filter of a variant: two for a bool (K:recipientpreference.go:140-147@4b86a0d). */
  private renderVariantEntries(variant: IUnionVariantModel): string[] {
    const sharedType = this.findSharedType(variant);
    const typeFilters = sharedType === null ? ['gjson.JSON'] : sharedType.typeFilters;
    const typeExpression =
      sharedType === null
        ? `${this.toModelName(variant)}{}`
        : `shared.${sharedType.name}(${sharedType.zeroValue})`;
    return typeFilters.flatMap((typeFilter) => [
      '\t\tapijson.UnionVariant{',
      ...this.goSourceService.alignColumns(
        [
          ['TypeFilter:', `${typeFilter},`],
          ['Type:', `reflect.TypeOf(${typeExpression}),`],
        ],
        '\t\t\t',
      ),
      '\t\t},',
    ]);
  }

  /** The doc comment's name of each variant: `shared.UnionString` or the model's name. */
  private listVariantNames(variants: readonly IUnionVariantModel[]): string[] {
    return variants.map((variant) => {
      const sharedType = this.findSharedType(variant);
      return sharedType === null ? `[${this.toModelName(variant)}]` : `[shared.${sharedType.name}]`;
    });
  }

  /** `[A]`, `[A] or [B]`, `[A], [B] or [C]` (L:authrulev2.go:4517-4518@008aeaf). */
  private joinWithOr(names: readonly string[]): string {
    const last = names.at(-1) ?? '';
    return names.length < 2 ? last : `${names.slice(0, -1).join(', ')} or ${last}`;
  }

  /** The `shared` type of a primitive variant, or `null` for a model. */
  private findSharedType(variant: IUnionVariantModel): IGoV1SharedUnionType | null {
    const { type } = variant;
    return type.kind === TypeReferenceKind.primitive
      ? (goV1SharedUnionTypes.get(type.primitive) ?? null)
      : null;
  }

  /** A model variant's type name. */
  private toModelName(variant: IUnionVariantModel): string {
    return variant.type.kind === TypeReferenceKind.model ? variant.type.name : variant.name;
  }
}
