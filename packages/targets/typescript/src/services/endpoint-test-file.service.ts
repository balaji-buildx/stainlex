import {
  type IMethodModel,
  type IParameterModel,
  type ISdkModel,
  isParameterRequiredInSignature,
  isParamsField,
  isPositionalArgument,
  mockServerBaseUrl,
  ParameterLocation,
  testBaseUrlVariable,
} from '@stainlex/sdk-model';
import {
  type IOutputFile,
  type IUnwritableShape,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IEndpointTestScope } from '../interfaces/i-endpoint-test-scope.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { TestValueService } from './test-value.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypePositionService } from './type-position.service.js';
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
 * The SDK model carries types, not the spec's examples, so `TestValueService` derives every value
 * from the type alone.
 *
 * The client is imported by the package's name, from the SDK model's `targetPackages`, as a user
 * imports it (G47-I3); the SDK's tsconfig and Jest config map that name to `src/index`.
 */
export class EndpointTestFileService {
  /**
   * @param typeScriptNamingService - cases the method, option and argument names.
   * @param typeDeclarationService - says which parameters the signature requires.
   * @param testValueService - derives the value each parameter and client option is given.
   * @param typePositionService - builds the request scope the values are derived in.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly testValueService: TestValueService,
    private readonly typePositionService: TypePositionService,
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
    const baseContext: ITestValueContext = {
      includesOptional: false,
      model,
      typeScope: this.typePositionService.buildScope(TypePosition.request, model.models),
      isCoerced: false,
      modelsInProgress: [],
      findings: null,
    };
    const tests = scope.methods.flatMap((method) =>
      testVariants.map((variant) => this.buildTest(scope.receiver, method, variant, baseContext)),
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
   * Lists what the test values of a method cannot be derived for, by running the render that
   * writes them over both test variants, so the refusal and the written value come from one
   * traversal. Nothing is written.
   *
   * @param ownerPath - the dotted resource path the method is on, or `client`.
   * @param method - the method.
   * @param model - the SDK model.
   * @returns the shapes the render recorded, in parameter order, possibly repeated.
   */
  listTestShapes(ownerPath: string, method: IMethodModel, model: ISdkModel): IUnwritableShape[] {
    const shapes: IUnwritableShape[] = [];
    const typeScope = this.typePositionService.buildScope(TypePosition.request, model.models);
    for (const { includesOptional } of testVariants) {
      this.buildArguments(method, {
        includesOptional,
        model,
        typeScope,
        isCoerced: false,
        modelsInProgress: [],
        findings: {
          shapes,
          subject: `method ${ownerPath}.${method.name}`,
          specPointer: method.specPointer,
        },
      });
    }
    return shapes;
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
          `${this.typeScriptNamingService.toCamelCase(option.name, model.casing)}: ${this.testValueService.renderOptionValue(option, model)},`,
      );
    return [
      `const client = new ${model.client.className}({`,
      ...options,
      `baseURL: process.env['${testBaseUrlVariable}'] ?? '${mockServerBaseUrl}',`,
      '});',
    ].join('\n');
  }

  /**
   * Writes one test: it calls the method and, when the method has a JSON response, checks that one
   * came back.
   */
  private buildTest(
    receiver: string,
    method: IMethodModel,
    variant: (typeof testVariants)[number],
    baseContext: ITestValueContext,
  ): string {
    const methodName = this.typeScriptNamingService.toCamelCase(
      method.name,
      baseContext.model.casing,
    );
    const context: ITestValueContext = {
      ...baseContext,
      includesOptional: variant.includesOptional,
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
   * test, as a caller would leave it out. Its body fields are the ones the body's object keywords
   * allow (`TestValueService.selectParamsFields`, T4).
   */
  private buildArguments(method: IMethodModel, context: ITestValueContext): string[] {
    const positional = method.parameters
      .filter(isPositionalArgument)
      .map((parameter) => this.renderParameterValue(parameter, context));
    const paramsFields = method.parameters.filter(isParamsField);
    const bodyFields = this.testValueService.selectParamsFields(
      paramsFields.filter(({ location }) => location === ParameterLocation.body),
      method.paramsObjectConstraints,
      context,
    );
    const fields = paramsFields.filter((parameter) =>
      parameter.location === ParameterLocation.body
        ? bodyFields.includes(parameter)
        : context.includesOptional || isParameterRequiredInSignature(parameter),
    );
    const composedEntries = this.testValueService.renderComposedEntries(
      method.paramsComposedModels,
      fields.map(({ name }) => name),
      context,
    );
    if (fields.length === 0 && composedEntries.length === 0) {
      return positional;
    }
    const fieldEntries = fields.map(
      (parameter) =>
        `${this.typeScriptNamingService.toPropertyKey(parameter.name)}: ${this.renderParameterValue(parameter, context)}`,
    );
    return [...positional, `{ ${[...composedEntries, ...fieldEntries].join(', ')} }`];
  }

  /**
   * Writes a parameter's value, named after the parameter's SDK name. Any parameter but a body field
   * reaches the mock as text, which it coerces before validating (`isCoerced`, D3 I2).
   */
  private renderParameterValue(parameter: IParameterModel, context: ITestValueContext): string {
    const { findings } = context;
    const coercedContext: ITestValueContext = {
      ...context,
      isCoerced: parameter.location !== ParameterLocation.body,
    };
    const parameterContext: ITestValueContext =
      findings === null
        ? coercedContext
        : {
            ...coercedContext,
            findings: {
              ...findings,
              subject: `parameter ${parameter.wireName} of ${findings.subject}`,
              specPointer: parameter.specPointer,
            },
          };
    return (
      this.testValueService.renderValue(parameter.type, parameter.name, parameterContext) ?? '{}'
    );
  }
}
