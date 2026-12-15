import { type IModelDefinition, ModelWireUse, TypeReferenceKind } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { goTarget, sharedResourceName } from '../constants/go-target.constant.js';
import {
  isDeclaredInResource,
  listParamsFields,
  listRequestProperties,
  listResponseProperties,
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';
import { toGoStringLiteral } from '../constants/go-string-literal.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import type { IGoConstantType } from '../interfaces/i-go-constant-type.js';
import type { IGoDeclaredName } from '../interfaces/i-go-declared-name.js';
import type { IGoOneLineFunction } from '../interfaces/i-go-one-line-function.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoWrittenResource } from '../interfaces/i-go-written-resource.js';
import type { GoSourceService } from './go-source.service.js';
import type { GoTypeService } from './go-type.service.js';
import type { ResponseTypeService } from './response-type.service.js';

/** Where the v2 constant types live (H:shared/constant/constants.go@8dd4897). */
const constantFilePath = 'shared/constant/constants.go';

/**
 * The longest a constant's `Default` or `MarshalJSON` is written on one line; a longer one is
 * written over three. A bounds the cut to 102–104 characters, unaligned: its longest one-line
 * `MarshalJSON` is 102 and its shortest split one 105, its longest one-line `Default` 100 and its
 * shortest split one 106 (A:shared/constant/constants.go:170-480@80df704). The exact cut is
 * UNCONFIRMED.
 */
const oneLineFunctionWidth = 102;

/** The scope the clash check gives the constant package's names. */
const constantScope = 'package constant';

/** The declarations before the constants (H:shared/constant/constants.go:9-19@8dd4897). */
const leadingDeclarations: readonly string[] = [
  'type Constant[T any] interface {\n\tDefault() T\n}',
  [
    "// ValueOf gives the default value of a constant from its type. It's helpful when",
    '// constructing constants as variants in a one-of. Note that empty structs are',
    '// marshalled by default. Usage: constant.ValueOf[constant.Foo]()',
    'func ValueOf[T Constant[T]]() T {\n\tvar t T\n\treturn t.Default()\n}',
  ].join('\n'),
];

/** The declarations after the constants (H:shared/constant/constants.go:21-32@8dd4897). */
const trailingDeclarations: readonly string[] = [
  'type constant[T any] interface {\n\tConstant[T]\n\t*T\n}',
  [
    'func marshalString[T ~string, PT constant[T]](v T) ([]byte, error) {',
    '\tvar zero T',
    '\tif v == zero {',
    '\t\tv = PT(&v).Default()',
    '\t}',
    '\treturn shimjson.Marshal(string(v))',
    '}',
  ].join('\n'),
];

/**
 * Writes `shared/constant/constants.go`, the package of the v2 string constants, on every v2 SDK
 * (task 448).
 *
 * @remarks
 * - H ships the file with no constant at all: `Constant`, `ValueOf`, the private `constant`
 *   interface and `marshalString` (H:shared/constant/constants.go:1-32@8dd4897).
 * - Each constant adds a type with an `// Always "<value>"` comment, a `Default` returning its
 *   value and a `MarshalJSON` through `marshalString`, in three blocks after `ValueOf`
 *   (A:shared/constant/constants.go:34-480@80df704). A's `ModelNonStreamingTokens` is a hand edit
 *   and not written.
 * - The constants are sorted by value with `_` before every other character: all 135 of A's are in
 *   that order, and in no plainer one (by value, `text_editor_code_execution_view_result` precedes
 *   `text/plain`). Whether the rule is that, or another giving the same order, is UNCONFIRMED.
 */
export class ConstantFileService {
  /**
   * @param goSourceService - aligns as gofmt does.
   * @param goTypeService - names the constant types.
   * @param responseTypeService - says which declared models are written as object models.
   */
  constructor(
    private readonly goSourceService: GoSourceService,
    private readonly goTypeService: GoTypeService,
    private readonly responseTypeService: ResponseTypeService,
  ) {}

  /**
   * Lists every constant the SDK's structs use: the string constant fields of each declared object
   * model, in a written resource or `$shared`, on its response struct and its params form, then of
   * each written method's params (task 449), then of each method's own response struct
   * (`ResponseTypeService.toMethodResponse`, task 636 B3).
   *
   * @param context - the SDK model and its naming.
   * @returns each value once, in model, then method params, then method response, and field order.
   */
  listConstants(context: IGoTypeContext): IGoConstantType[] {
    const resources = listWrittenResources(context.model.resources);
    const constants = new Map<string, IGoConstantType>();
    const objectModels = context.model.models.filter((definition) =>
      this.isWrittenObjectModel(definition, resources, context),
    );
    const types = [
      ...objectModels.flatMap(({ properties, wireUse }) => [
        ...(wireUse === ModelWireUse.request ? [] : listResponseProperties(properties)),
        ...(wireUse === ModelWireUse.response ? [] : listRequestProperties(properties)),
      ]),
      ...resources.flatMap(({ methods }) => listWrittenMethods(methods).flatMap(listParamsFields)),
      ...resources.flatMap(({ methods }) =>
        listWrittenMethods(methods).flatMap((method) =>
          listResponseProperties(
            this.responseTypeService.toMethodResponse(method, context)?.type.properties ?? [],
          ),
        ),
      ),
    ].map(({ type }) => type);
    for (const type of types) {
      const typeName = this.goTypeService.toConstantTypeName(type, context.namingContext);
      if (typeName !== null && type.kind === TypeReferenceKind.constant) {
        constants.set(String(type.value), { value: String(type.value), typeName });
      }
    }
    return [...constants.values()];
  }

  /** Whether a declared model is written as an object model of a written resource or `$shared`. */
  private isWrittenObjectModel(
    definition: IModelDefinition,
    resources: readonly IGoWrittenResource[],
    context: IGoTypeContext,
  ): boolean {
    const isPlaced =
      resources.some((resource) => isDeclaredInResource(definition, resource)) ||
      isDeclaredInResource(definition, { resourcePath: [sharedResourceName] });
    return (
      isPlaced &&
      !definition.excludedTargets.includes(goTarget) &&
      this.responseTypeService.toModelKind(definition, context) === GoModelKind.object
    );
  }

  /**
   * Lists the names the constant package declares, for the name-clash check: its fixed
   * declarations, then one type per constant.
   *
   * @param context - the SDK model and its naming.
   * @returns each name with what declares it, in file order.
   */
  listDeclaredNames(context: IGoTypeContext): IGoDeclaredName[] {
    return [
      ...this.goSourceService
        .listTopLevelNames([...leadingDeclarations, ...trailingDeclarations].join('\n'))
        .map((name) => ({ scope: constantScope, name, source: 'the constant package' })),
      ...this.listConstants(context).map(({ typeName, value }) => ({
        scope: constantScope,
        name: typeName,
        source: `constant '${value}'`,
      })),
    ];
  }

  /**
   * Writes the constant package.
   *
   * @param constants - every constant a written type uses, each once.
   * @param context - the SDK.
   * @returns the file.
   */
  buildFile(constants: readonly IGoConstantType[], context: IGoSdkContext): IOutputFile {
    const sorted = [...constants].sort((first, second) =>
      this.toSortKey(first.value) < this.toSortKey(second.value) ? -1 : 1,
    );
    const constantBlocks =
      sorted.length === 0
        ? []
        : [
            this.goSourceService
              .alignColumns(
                sorted.map(({ typeName, value }) => [
                  `type ${typeName} string`,
                  `// Always ${toGoStringLiteral(value)}`,
                ]),
                '',
              )
              .join('\n'),
            this.renderFunctions(
              sorted.map(({ typeName, value }) => ({
                signature: `func (c ${typeName}) Default() ${typeName}`,
                statement: `return ${toGoStringLiteral(value)}`,
              })),
            ),
            this.renderFunctions(
              sorted.map(({ typeName }) => ({
                signature: `func (c ${typeName}) MarshalJSON() ([]byte, error)`,
                statement: 'return marshalString(c)',
              })),
            ),
          ];
    return {
      path: constantFilePath,
      content: [
        `${context.header}package constant`,
        `import (\n\tshimjson "${context.modulePath}/internal/encoding/json"\n)`,
        ...leadingDeclarations,
        ...constantBlocks,
        ...trailingDeclarations,
      ]
        .join('\n\n')
        .concat('\n'),
    };
  }

  /**
   * Writes one-statement functions: each on one line when it fits, its body aligned with its
   * neighbours' as gofmt aligns one-liners, else over three lines, which ends the run.
   */
  private renderFunctions(functions: readonly IGoOneLineFunction[]): string {
    const lines: string[] = [];
    let run: string[][] = [];
    for (const { signature, statement } of functions) {
      if (`${signature} { ${statement} }`.length <= oneLineFunctionWidth) {
        run.push([signature, `{ ${statement} }`]);
      } else {
        lines.push(
          ...this.goSourceService.alignColumns(run, ''),
          `${signature} {`,
          `\t${statement}`,
          '}',
        );
        run = [];
      }
    }
    return [...lines, ...this.goSourceService.alignColumns(run, '')].join('\n');
  }

  /** The key the constants sort by: the value, with `_` before every other character. */
  private toSortKey(value: string): string {
    return value.replaceAll('_', '\u0000');
  }
}
