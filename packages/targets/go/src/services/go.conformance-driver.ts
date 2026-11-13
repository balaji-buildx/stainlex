import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type IMethodModel,
  type IResourceModel,
  type ISdkModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type IConformanceDriver,
  type IOutputFile,
  type IToolCommand,
  singleConformanceBuildVariants,
  singleConformanceRunVariants,
  ToolchainKind,
} from '@stainlex/writer-kit';

import { goTarget, runtimeModulePath } from '../constants/go-target.constant.js';
import {
  listBodyFields,
  listPathArguments,
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';
import type { IGoConformanceDriverParts } from '../interfaces/i-go-conformance-driver-parts.js';
import type { IGoNamingContext } from '../interfaces/i-go-naming-context.js';

/** `conformance/main.go`, the driver template, resolved the same way from `src/services/` and `dist/services/`. */
const defaultTemplatePath = fileURLToPath(new URL('../../conformance/main.go', import.meta.url));

/**
 * The folder under the fixture root that the Go SDK is written to, which the driver module replaces
 * the SDK with (`IConformanceDriver.sdkDirectoryName`). Unconfirmed name.
 */
export const goSdkDirectoryName = 'sdk-go';

/** The driver's own module path; it never ships, so it names no SDK. */
const driverModulePath = 'stainlex.invalid/conformance';

/** The driver program the compile writes into `build/`, with Windows' extension there. */
const driverBinaryName = process.platform === 'win32' ? 'driver.exe' : 'driver';

/** What a call case returns when an argument cannot be read. */
const faultReturn = '\t\t\treturn callOutcome{fault: err.Error()}';

/**
 * The Go target's conformance driver (F20, M4 task 326): a `main.go` that runs a scenario's calls
 * through one generated Go SDK, compiled once per fixture and run per scenario as a built binary
 * (controller ruling ON-11, `ToolchainKind.builtBinary`).
 *
 * @remarks
 * - Go cannot call a method by name, so the dispatch is written for each SDK: one `case` per written
 *   method, by its neutral `<resource>.<method>` name, and one per client option, by its config name.
 * - The driver module requires the SDK and replaces it with `../sdk-go` (its `sdkDirectoryName`);
 *   `go build -mod=mod` records
 *   the requirements it reads, from the module cache or `GOPROXY`.
 * - It runs only the `await` mode; any other mode, input key, argument or option is a fault, never
 *   silently ignored. A status error's `errorClass` is `api`: the Go SDK has one error type
 *   (go-output-observed-v1, "Errors").
 */
export class GoConformanceDriver implements IConformanceDriver {
  readonly target = goTarget;

  /** {@inheritDoc IConformanceDriver.sdkDirectoryName} */
  readonly sdkDirectoryName = goSdkDirectoryName;

  /** {@inheritDoc IConformanceDriver.runVariants} */
  readonly runVariants = singleConformanceRunVariants;

  /**
   * {@inheritDoc IConformanceDriver.buildVariants}
   *
   * @remarks
   * One variant until the Go surfaces are written (design §3.0.4: `v1` and `v2`).
   */
  readonly buildVariants = singleConformanceBuildVariants;

  /**
   * @param parts - the writer's naming, type, source, module path and surface services.
   */
  constructor(private readonly parts: IGoConformanceDriverParts) {}

  /**
   * {@inheritDoc IConformanceDriver.prepareCommands}
   *
   * @remarks
   * One command, `go -C conformance build -mod=mod -o ../build/driver[.exe] .`, run in the fixture
   * root.
   */
  prepareCommands(): readonly IToolCommand[] {
    return [
      {
        command: 'go',
        toolchain: ToolchainKind.go,
        args: ['-C', 'conformance', 'build', '-mod=mod', '-o', `../build/${driverBinaryName}`, '.'],
      },
    ];
  }

  /** {@inheritDoc IConformanceDriver.files} */
  files(model: ISdkModel): readonly IOutputFile[] {
    return [
      { path: 'conformance/go.mod', content: this.buildGoMod(model) },
      { path: 'conformance/main.go', content: this.buildMain(model) },
    ];
  }

  /** {@inheritDoc IConformanceDriver.runCommand} */
  runCommand(directory: string): IToolCommand {
    return {
      command: join(directory, 'build', driverBinaryName),
      toolchain: ToolchainKind.builtBinary,
      args: [],
    };
  }

  /** The driver module's `go.mod`: the SDK, replaced by the fixture's own. */
  private buildGoMod(model: ISdkModel): string {
    const { modulePath, goVersion } = this.parts.modulePathService.requireModuleIdentity(
      model.goTarget,
    );
    return [
      `module ${driverModulePath}`,
      '',
      `go ${goVersion}`,
      '',
      `require ${modulePath} v0.0.0`,
      '',
      `replace ${modulePath} => ../${this.sdkDirectoryName}`,
      '',
    ].join('\n');
  }

  /** The template with the SDK's module path and the two dispatch slots filled. */
  private buildMain(model: ISdkModel): string {
    const slots = new Map([
      ['client-options', this.buildOptionCases(model)],
      ['calls', this.buildCallCases(model)],
    ]);
    const template = readFileSync(defaultTemplatePath, 'utf8').replace(/\r\n/g, '\n');
    const { modulePath } = this.parts.modulePathService.requireModuleIdentity(model.goTarget);
    const filled = this.parts.goSourceService.fillSlots(
      template.replaceAll(runtimeModulePath, modulePath),
      slots,
    );
    return this.parts.goSourceService.sortImportGroups(filled);
  }

  /** One `case` per client option: its config name to its `With<Option>` function. */
  private buildOptionCases(model: ISdkModel): string {
    const namingContext = this.parts.surfaceSelectionService.resolveNamingContext(model);
    return model.client.options
      .flatMap((option) => [
        `\tcase "${option.name}":`,
        '\t\tvar text string',
        '\t\tif err := json.Unmarshal(value, &text); err != nil {',
        `\t\t\treturn nil, fmt.Errorf("client option ${option.name}: %w", err)`,
        '\t\t}',
        `\t\treturn option.${this.parts.goNamingService.toOptionFunctionName(option, namingContext)}(text), nil`,
      ])
      .join('\n');
  }

  /** One `case` per written method, in the writer's order. */
  private buildCallCases(model: ISdkModel): string {
    const namingContext = this.parts.surfaceSelectionService.resolveNamingContext(model);
    return listWrittenResources(model.resources)
      .flatMap((resource) =>
        listWrittenMethods(resource.methods).flatMap((method) =>
          this.buildCallCase(resource, method, namingContext),
        ),
      )
      .join('\n');
  }

  /**
   * One method's case: refuse an argument it does not take, read its path arguments and body
   * fields by wire name, call it, and report its result.
   */
  private buildCallCase(
    resource: IResourceModel,
    method: IMethodModel,
    namingContext: IGoNamingContext,
  ): string[] {
    const pathArguments = listPathArguments(method);
    const bodyFields = listBodyFields(method);
    const wireNames = [...pathArguments, ...bodyFields].map(({ wireName }) => `, "${wireName}"`);
    const hasArguments = wireNames.length > 0;
    const callArguments = [
      'ctx',
      ...pathArguments.map((_parameter, index) => `arg${index}`),
      ...(bodyFields.length > 0 ? ['body'] : []),
    ];
    return [
      `\tcase "${resource.name}.${method.name}":`,
      `\t\tif err := checkArgs(call.Args${wireNames.join('')}); err != nil {`,
      '\t\t\treturn callOutcome{fault: err.Error()}',
      '\t\t}',
      ...(hasArguments ? ['\t\tvar err error'] : []),
      ...pathArguments.flatMap((parameter, index) => [
        `\t\tvar arg${index} string`,
        `\t\tif arg${index}, err = requireArg[string](call.Args, "${parameter.wireName}"); err != nil {`,
        faultReturn,
        '\t\t}',
      ]),
      ...this.buildBodyLines(resource, method, namingContext),
      `\t\treturn ${this.toResultFunction(method)}(client.${this.parts.goNamingService.toExportedName(resource.name, namingContext)}.${this.parts.goNamingService.toMethodName(method.name, namingContext)}(${callArguments.join(', ')}))`,
    ];
  }

  /** The params struct, each field read as required or optional. */
  private buildBodyLines(
    resource: IResourceModel,
    method: IMethodModel,
    namingContext: IGoNamingContext,
  ): string[] {
    const bodyFields = listBodyFields(method);
    if (bodyFields.length === 0) {
      return [];
    }
    const typeName = this.parts.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      namingContext,
    );
    return [
      `\t\tbody := sdk.${typeName}{}`,
      ...bodyFields.flatMap((parameter) => {
        const baseType = this.parts.goTypeService.requireParamsFieldType(
          parameter.type,
          true,
          `body field ${parameter.wireName}`,
        );
        const reader = parameter.isRequired ? 'requireArg' : 'optionalArg';
        const fieldName = this.parts.goNamingService.toExportedName(parameter.name, namingContext);
        return [
          `\t\tif body.${fieldName}, err = ${reader}[${baseType}](call.Args, "${parameter.wireName}"); err != nil {`,
          faultReturn,
          '\t\t}',
        ];
      }),
    ];
  }

  /**
   * The template helper that reports a method's result: a model by its raw JSON, a list of models
   * by theirs, any other value as Go encodes it, or nothing.
   */
  private toResultFunction(method: IMethodModel): string {
    const { responseType } = method;
    if (this.parts.goTypeService.toMethodResultType(method) === null || responseType === null) {
      return 'emptyResult';
    }
    if (responseType.kind === TypeReferenceKind.model) {
      return 'modelResult';
    }
    const isModelList =
      responseType.kind === TypeReferenceKind.array &&
      responseType.items.kind === TypeReferenceKind.model;
    return isModelList ? 'listResult' : 'valueResult';
  }
}
