import {
  type IClientOptionModel,
  type IConstantTypeReference,
  type IEnumTypeReference,
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  type IPropertyModel,
  type ISdkModel,
  mockServerBaseUrl,
  PrimitiveKind,
  testBaseUrlVariable,
  type IUnionTypeReference,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IOutputFile, UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { IEndpointTestScope } from '../interfaces/i-endpoint-test-scope.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The two tests every method gets, in order: the second sends every parameter, the first does not. */
const testVariants = [
  { title: 'only required params', includesOptional: false },
  { title: 'required and optional params', includesOptional: true },
];

/**
 * Builds an endpoint test file (`tests/api-resources/<resource path>.test.ts`, or `top-level.test.ts`
 * for the client's own methods): for every method, one test that calls it with only its required
 * parameters and one that calls it with all of them, against the mock server (F35).
 *
 * @remarks
 * The SDK model carries types, not the spec's examples, so every value is derived from the type
 * alone: a string is its own parameter name, a number is `0`, a boolean is `true`, an array holds
 * one item, and a model or object is filled from its properties. The same model always yields the
 * same text (P3). A model that contains itself is cut at its second appearance, because a finite
 * value cannot hold it.
 *
 * The client is imported by the package's name, from the SDK model's `targetPackages`, as a user
 * imports it (G47-I3); the SDK's tsconfig and Jest config map that name to `src/index`.
 */
export class EndpointTestFileService {
  /**
   * @param typeScriptNamingService - cases the method, option and argument names.
   * @param typeDeclarationService - says which parameters the signature requires.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
  ) {}

  /**
   * Builds one endpoint test file.
   *
   * @param scope - the file's path, the methods it tests and what they are called on.
   * @param model - the SDK model, for the client's options and the models the parameters name.
   * @returns the file, unformatted and without the generated-file header.
   * @throws UnwritableSdkModelException when the SDK model names no TypeScript package, which the
   *   unwritable-shape finder lists first.
   */
  buildTestFile(scope: IEndpointTestScope, model: ISdkModel): IOutputFile {
    const { className } = model.client;
    const tests = scope.methods.flatMap((method) =>
      testVariants.map((variant) => this.buildTest(scope.receiver, method, variant, model)),
    );
    const packageName = model.targetPackages.find(
      ({ target }) => target === typescriptTarget,
    )?.packageName;
    if (packageName === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        scope.path,
        'no package name to import',
      );
    }
    return {
      path: scope.path,
      content: [
        `import ${className} from '${packageName}';`,
        '',
        this.buildClientConstant(model),
        '',
        `describe('${scope.title}', () => {`,
        tests.join('\n\n'),
        '});',
        '',
      ].join('\n'),
    };
  }

  /**
   * Writes the client every test shares: required options with placeholder values, pointed at the
   * mock server unless `TEST_API_BASE_URL` names another.
   */
  private buildClientConstant(model: ISdkModel): string {
    const options = model.client.options
      .filter((option) => option.isRequired)
      .map(
        (option) =>
          `${this.typeScriptNamingService.toCamelCase(option.name, model.casing)}: ${this.renderOptionValue(option, model)},`,
      );
    return [
      `const client = new ${model.client.className}({`,
      ...options,
      `baseURL: process.env['${testBaseUrlVariable}'] ?? '${mockServerBaseUrl}',`,
      '});',
    ].join('\n');
  }

  /**
   * Writes a placeholder for a required client option: `'My API Key'` for a string.
   */
  private renderOptionValue(option: IClientOptionModel, model: ISdkModel): string {
    return option.type === PrimitiveKind.string || option.type === PrimitiveKind.unknown
      ? `'My ${this.typeScriptNamingService.toTitleWords(option.name, model.casing)}'`
      : this.renderPrimitive(option.type, option.name);
  }

  /**
   * Writes one test: it calls the method and, when the method has a JSON response, checks that one
   * came back.
   */
  private buildTest(
    receiver: string,
    method: IMethodModel,
    variant: (typeof testVariants)[number],
    model: ISdkModel,
  ): string {
    const methodName = this.typeScriptNamingService.toCamelCase(method.name, model.casing);
    const context: ITestValueContext = {
      includesOptional: variant.includesOptional,
      model,
      modelsInProgress: [],
    };
    const call = `${receiver}.${methodName}(${this.buildArguments(method, context).join(', ')})`;
    const isAlwaysPresent =
      method.responseType !== null &&
      (method.responseEnvelopeProperty === null || method.isResponseEnvelopePropertyRequired);
    const body = isAlwaysPresent
      ? [`const response = await ${call};`, 'expect(response).toBeDefined();']
      : [`await ${call};`];
    return [`test('${methodName}: ${variant.title}', async () => {`, ...body, '});'].join('\n');
  }

  /**
   * Builds the call's arguments: every positional parameter, then the params object when it has any
   * field to send. A params object with no required or soft-required field is left out of the first
   * test, as a caller would leave it out.
   */
  private buildArguments(method: IMethodModel, context: ITestValueContext): string[] {
    const positional = method.parameters
      .filter((parameter) => parameter.isPositional)
      .map((parameter) => this.renderParameterValue(parameter, context));
    const fields = method.parameters.filter(
      (parameter) =>
        !parameter.isPositional &&
        (context.includesOptional || this.typeDeclarationService.isRequiredInSignature(parameter)),
    );
    if (fields.length === 0) {
      return positional;
    }
    const entries = fields.map(
      (parameter) =>
        `${this.typeScriptNamingService.toPropertyKey(parameter.wireName)}: ${this.renderParameterValue(parameter, context)}`,
    );
    return [...positional, `{ ${entries.join(', ')} }`];
  }

  /**
   * Writes a parameter's value, named after the parameter.
   */
  private renderParameterValue(parameter: IParameterModel, context: ITestValueContext): string {
    return this.renderValue(parameter.type, parameter.wireName, context) ?? '{}';
  }

  /**
   * Derives a value for a type.
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns the value as TypeScript, or `null` when the type cannot hold a finite value, in which
   *   case the property is left out.
   */
  private renderValue(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
  ): string | null {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.renderPrimitive(type.primitive, name);
      case TypeReferenceKind.array:
        return this.renderArrayValue(type.items, name, context);
      case TypeReferenceKind.object:
        return this.renderObject(type.properties, context);
      case TypeReferenceKind.model:
        return this.renderModel(type.name, type.isNullable, context);
      case TypeReferenceKind.enum:
      case TypeReferenceKind.constant:
      case TypeReferenceKind.union:
        return this.renderChoiceValue(type, name);
    }
  }

  /**
   * Writes a list of one element, or an empty list when the element cannot hold a finite value.
   */
  private renderArrayValue(items: TypeReference, name: string, context: ITestValueContext): string {
    const item = this.renderValue(items, name, context);
    return item === null ? '[]' : `[${item}]`;
  }

  /**
   * Writes the value of a type that chooses among values or types: an enum keeps M0's value for its
   * primitive and a constant is its own value.
   *
   * @throws UnwritableSdkModelException for a union, whose type the finder lists first.
   */
  private renderChoiceValue(
    type: IEnumTypeReference | IConstantTypeReference | IUnionTypeReference,
    name: string,
  ): string {
    if (type.kind === TypeReferenceKind.enum) {
      return this.renderPrimitive(type.primitive, name);
    }
    if (type.kind === TypeReferenceKind.constant) {
      return typeof type.value === 'string'
        ? this.renderPrimitive(PrimitiveKind.string, type.value)
        : String(type.value);
    }
    throw new UnwritableSdkModelException(
      typescriptTarget,
      `a test value for ${name}`,
      'union types are written from F21 (M1b)',
    );
  }

  /**
   * Writes a primitive's value. A string is its own name, so two fields never share a value.
   */
  private renderPrimitive(primitive: PrimitiveKind, name: string): string {
    switch (primitive) {
      case PrimitiveKind.integer:
      case PrimitiveKind.number:
        return '0';
      case PrimitiveKind.boolean:
        return 'true';
      case PrimitiveKind.string:
      case PrimitiveKind.unknown:
        return `'${name.replace(/[\\']/g, '\\$&')}'`;
    }
  }

  /**
   * Writes an object literal of the properties that are required, or all of them.
   */
  private renderObject(properties: readonly IPropertyModel[], context: ITestValueContext): string {
    const entries = properties
      .filter((property) => context.includesOptional || property.isRequired)
      .flatMap((property) => {
        const value = this.renderValue(property.type, property.wireName, context);
        return value === null
          ? []
          : [`${this.typeScriptNamingService.toPropertyKey(property.wireName)}: ${value}`];
      });
    return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
  }

  /**
   * Writes a declared model as an object literal. A model already being filled further out cannot be
   * written again, so it is `null` (the value) when the reference allows that, else left out.
   */
  private renderModel(
    name: string,
    isNullable: boolean,
    context: ITestValueContext,
  ): string | null {
    if (context.modelsInProgress.includes(name)) {
      return isNullable ? 'null' : null;
    }
    const definition: IModelDefinition | undefined = context.model.models.find(
      (candidate) => candidate.name === name,
    );
    const aliasOf = definition?.aliasOf ?? null;
    if (aliasOf !== null) {
      return this.renderModel(aliasOf, isNullable, context);
    }
    return definition === undefined
      ? '{}'
      : this.renderObject(definition.properties, {
          ...context,
          modelsInProgress: [...context.modelsInProgress, name],
        });
  }
}
