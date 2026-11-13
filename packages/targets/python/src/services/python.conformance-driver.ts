import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ISdkModel } from '@stainlex/sdk-model';
import {
  ConformanceCallShape,
  type IConformanceDriver,
  type IConformanceNameMap,
  type IOutputFile,
  type IToolCommand,
  singleConformanceBuildVariants,
  singleConformanceRunVariants,
  ToolchainKind,
} from '@stainlex/writer-kit';

import {
  builtInClientOptionNames,
  builtInRequestOptionNames,
} from '../constants/conformance-option-names.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import type { PythonLayoutService } from './python-layout.service.js';

/** The driver script, `conformance/driver.py` in this package, from `src/services/` or `dist/services/`. */
const defaultDriverScriptPath = fileURLToPath(
  new URL('../../conformance/driver.py', import.meta.url),
);

/**
 * The folder under the fixture root that the Python SDK is written to
 * (`IConformanceDriver.sdkDirectoryName`); the driver script imports it from `<root>/sdk/src`.
 */
const pythonSdkDirectoryName = 'sdk';

/** Where the driver script goes, relative to the fixture root. */
const driverScriptPath = 'conformance/driver.py';

/** A line break as Windows, old Mac or POSIX tools write it. */
const lineBreakPattern = /\r\n?/g;

/**
 * The Python target's conformance driver (F20, D69): a Python script that runs a scenario's calls
 * through the fixture's skeleton SDK, and the command that runs it.
 *
 * @remarks
 * - The script (`conformance/driver.py` in this package) imports the SDK from `sdk/src`, so the SDK is
 *   never installed. Its own dependencies (httpx and pydantic) must be installed for the Python the
 *   `python` toolchain resolves to: the e2e installs them from the seeded wheelhouse (task 324).
 * - There is no prepare step; the script runs as it is on the `python` toolchain, with the runner's
 *   `<input.json> <report.json>` appended.
 * - The name map names the methods the writer writes, under the names it writes them: snake_case
 *   members, the path parameters positional, no params argument (the skeleton writes none).
 * - Every file is LF only, so the output is the same bytes on every platform (P3).
 */
export class PythonConformanceDriver implements IConformanceDriver {
  readonly target = pythonTarget;

  /** {@inheritDoc IConformanceDriver.sdkDirectoryName} */
  readonly sdkDirectoryName = pythonSdkDirectoryName;

  /**
   * {@inheritDoc IConformanceDriver.runVariants}
   *
   * @remarks
   * One variant until the async client is written (design §3.0.4: `sync` and `async`).
   */
  readonly runVariants = singleConformanceRunVariants;

  /** {@inheritDoc IConformanceDriver.buildVariants} */
  readonly buildVariants = singleConformanceBuildVariants;

  /**
   * @param pythonLayoutService - lists the written resources and methods.
   * @param scriptPath - the driver script; this package's `conformance/driver.py` by default.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly scriptPath: string = defaultDriverScriptPath,
  ) {}

  /** No prepare step: the script runs as it is. */
  prepareCommands(): readonly IToolCommand[] {
    return [];
  }

  /**
   * Builds the name map of one SDK.
   *
   * @param model - the SDK model of the fixture's SDK, inside the skeleton's scope.
   * @returns the client options (the model's, then the built-ins it does not name), the request
   *   options, and one `request` entry per written method, the resources in config order.
   */
  buildNameMap(model: ISdkModel): IConformanceNameMap {
    const modelOptionNames = new Set(model.client.options.map(({ name }) => name));
    return {
      clientOptions: [
        ...model.client.options.map(({ name }) => ({ neutral: name, target: name })),
        ...builtInClientOptionNames.filter(({ neutral }) => !modelOptionNames.has(neutral)),
      ],
      requestOptions: [...builtInRequestOptionNames],
      methods: this.pythonLayoutService.listWrittenResources(model).flatMap(({ resource }) =>
        this.pythonLayoutService.listWrittenMethods(resource.methods).map((method) => ({
          neutral: `${resource.name}.${method.name}`,
          memberPath: [resource.name, method.name],
          positionalArguments: method.parameters.map(({ wireName }) => wireName),
          hasParamsArgument: false,
          callShape: ConformanceCallShape.request,
          hasRequestOptionsArgument: true,
          webSocketEntry: null,
          browserWebSocketEntry: null,
        })),
      ),
    };
  }

  /** {@inheritDoc IConformanceDriver.files} */
  files(model: ISdkModel): readonly IOutputFile[] {
    return [
      {
        path: driverScriptPath,
        content: readFileSync(this.scriptPath, 'utf8').replace(lineBreakPattern, '\n'),
      },
      {
        path: 'conformance/name-map.json',
        content: `${JSON.stringify(this.buildNameMap(model), null, 2)}\n`,
      },
    ];
  }

  /**
   * The command that runs the driver: the script's absolute path on the `python` toolchain, so the
   * driver runner starts `python <root>/conformance/driver.py <input.json> <report.json>`.
   */
  runCommand(directory: string): IToolCommand {
    return {
      command: join(directory, driverScriptPath),
      toolchain: ToolchainKind.python,
      args: [],
    };
  }
}
