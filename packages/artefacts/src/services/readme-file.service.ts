import type { IStainlessConfig } from '@stainlex/config';
import type { ISdkModel } from '@stainlex/sdk-model';
import type { TypeScriptNamingService } from '@stainlex/target-typescript';
import type { IOutputFile } from '@stainlex/writer-kit';

import { exampleClientName } from '../constants/readme-example.constant.js';
import type { IReadmeExampleCall } from '../interfaces/i-readme-example-call.js';
import type { ReadmeExampleCallService } from './readme-example-call.service.js';
import type { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

/** The fence that opens a TypeScript code block in the README. */
const typeScriptFence = '```ts';

/** The fence that opens a shell code block in the README. */
const shellFence = '```sh';

/** The fence that closes any code block. */
const closingFence = '```';

/**
 * Writes the SDK's `README.md`: what it is, how to install and call it, and how it behaves when a
 * request fails, is retried or times out (F34).
 *
 * @remarks
 * M0 writes only the sections the generated runtime supports: installation, usage, errors, retries,
 * timeouts and requirements. Pagination, streaming, raw responses, logging and the rest arrive with
 * the runtime features they describe, so the README never documents something the SDK cannot do.
 * Every code block is TypeScript that compiles against the generated SDK, built from the SDK model
 * and `readme.example_requests.default` rather than written by hand.
 */
export class ReadmeFileService {
  /**
   * @param typeScriptNamingService - cases client option names the way the writer does.
   * @param readmeExampleCallService - renders the config's example request as a call.
   * @param typeScriptPackageFilesService - reads the package name the README installs.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly readmeExampleCallService: ReadmeExampleCallService,
    private readonly typeScriptPackageFilesService: TypeScriptPackageFilesService,
  ) {}

  /**
   * Builds the README.
   *
   * @param model - the SDK model: the client's name, options and defaults.
   * @param config - the validated config: the package name, the docs link and the example request.
   * @returns `README.md`.
   * @throws MissingPackageNameException when `targets.typescript.package_name` is absent.
   * @throws InvalidReadmeExampleException when the example request does not fit the SDK.
   * @remarks
   * Without `readme.example_requests.default` the README still has its install, usage and
   * requirements sections, but no code that calls a method: inventing a call would mean inventing
   * its arguments.
   */
  build(model: ISdkModel, config: IStainlessConfig): IOutputFile {
    const packageName = this.typeScriptPackageFilesService.requirePackageName(config);
    const defaultRequest = config.readme?.example_requests?.default;
    const call =
      defaultRequest === undefined
        ? null
        : this.readmeExampleCallService.build(model, defaultRequest);
    const sections = [
      this.buildIntroduction(model, config),
      this.buildInstallation(packageName),
      this.buildUsage(model, packageName, call),
      this.buildErrors(model, call),
      this.buildRetries(model, call),
      this.buildTimeouts(model, call),
      this.buildRequirements(),
    ];
    return { path: 'README.md', content: `${sections.join('\n\n')}\n` };
  }

  /**
   * Writes the title, the one-line description and the documentation link.
   *
   * @param model - the SDK model, for the client's name.
   * @param config - the validated config, for `organization.docs`.
   */
  private buildIntroduction(model: ISdkModel, config: IStainlessConfig): string {
    const className = model.client.className;
    const docsUrl = config.organization.docs;
    const lines = [
      `# ${className} TypeScript API Library`,
      `This library provides convenient access to the ${className} REST API from server-side TypeScript or JavaScript.`,
    ];
    if (docsUrl !== undefined) {
      lines.push(`The REST API documentation can be found at [${docsUrl}](${docsUrl}).`);
    }
    return lines.join('\n\n');
  }

  /**
   * Writes the install command.
   *
   * @param packageName - the npm package name.
   */
  private buildInstallation(packageName: string): string {
    return [
      '## Installation',
      [shellFence, `npm install ${packageName}`, closingFence].join('\n'),
    ].join('\n\n');
  }

  /**
   * Writes the usage section: the import, the client, and the example call when there is one.
   *
   * @param model - the SDK model.
   * @param packageName - the npm package name, which the example imports.
   * @param call - the example call, or `null` when the config has none.
   */
  private buildUsage(
    model: ISdkModel,
    packageName: string,
    call: IReadmeExampleCall | null,
  ): string {
    const className = model.client.className;
    const code = [
      `import ${className} from '${packageName}';`,
      '',
      this.buildClientConstruction(model, []),
    ];
    if (call !== null) {
      code.push(
        '',
        'async function main() {',
        `  const response = await ${this.renderCall(call)};`,
        '  console.log(response);',
        '}',
        '',
        'main();',
      );
    }
    return ['## Usage', this.fence(code)].join('\n\n');
  }

  /**
   * Writes the error-handling section and the status-to-class table of the generated runtime.
   *
   * @param model - the SDK model, for the client's name.
   * @param call - the example call to catch errors from, or `null` when there is none.
   */
  private buildErrors(model: ISdkModel, call: IReadmeExampleCall | null): string {
    const className = model.client.className;
    const lines = [
      '## Handling errors',
      'When the library is unable to connect to the API, or if the API returns a non-success status code (a 4xx or 5xx response), a subclass of `APIError` is thrown.',
    ];
    if (call !== null) {
      lines.push(
        this.fence([
          `const response = await ${this.renderCall(call)}.catch(async (err) => {`,
          `  if (err instanceof ${className}.APIError) {`,
          '    console.log(err.status); // 400',
          "    console.log(err.headers); // {server: 'nginx', ...}",
          '  } else {',
          '    throw err;',
          '  }',
          '});',
        ]),
      );
    }
    lines.push(
      'Error codes are as follows:',
      [
        '| Status Code | Error Type                 |',
        '| ----------- | -------------------------- |',
        '| 400         | `BadRequestError`          |',
        '| 401         | `AuthenticationError`      |',
        '| 403         | `PermissionDeniedError`    |',
        '| 404         | `NotFoundError`            |',
        '| 409         | `ConflictError`            |',
        '| 422         | `UnprocessableEntityError` |',
        '| 429         | `RateLimitError`           |',
        '| >=500       | `InternalServerError`      |',
        '| N/A         | `APIConnectionError`       |',
      ].join('\n'),
    );
    return lines.join('\n\n');
  }

  /**
   * Writes the retries section, with the default taken from the SDK model.
   *
   * @param model - the SDK model, for the client's default retry count.
   * @param call - the example call to override per request, or `null` when there is none.
   */
  private buildRetries(model: ISdkModel, call: IReadmeExampleCall | null): string {
    const { maxRetries } = model.client.retryPolicy;
    const perRequest =
      call === null
        ? []
        : [
            '',
            '// Or, configure per-request:',
            `await ${this.renderCall(call, '{ maxRetries: 5 }')};`,
          ];
    return [
      '### Retries',
      `Certain errors are automatically retried ${maxRetries} times by default, with a short exponential backoff. Connection errors (for example, due to a network connectivity problem), 408 Request Timeout, 409 Conflict, 429 Rate Limit, and >=500 Internal errors are all retried by default.`,
      'You can use the `maxRetries` option to configure or disable this:',
      this.fence([
        '// Configure the default for all requests:',
        this.buildClientConstruction(model, [`maxRetries: 0, // default is ${maxRetries}`]),
        ...perRequest,
      ]),
    ].join('\n\n');
  }

  /**
   * Writes the timeouts section, with the default taken from the SDK model.
   *
   * @param model - the SDK model, for the client's default timeout.
   * @param call - the example call to override per request, or `null` when there is none.
   */
  private buildTimeouts(model: ISdkModel, call: IReadmeExampleCall | null): string {
    const defaultSeconds = model.client.timeoutMs / 1000;
    const perRequest =
      call === null
        ? []
        : [
            '',
            '// Override per-request:',
            `await ${this.renderCall(call, '{ timeout: 5 * 1000 }')};`,
          ];
    return [
      '### Timeouts',
      `Requests time out after ${defaultSeconds} seconds by default. You can configure this with a \`timeout\` option, in milliseconds, which applies to each attempt of a request:`,
      this.fence([
        '// Configure the default for all requests:',
        this.buildClientConstruction(model, [
          `timeout: 20 * 1000, // 20 seconds (default is ${defaultSeconds} seconds)`,
        ]),
        ...perRequest,
      ]),
      'On timeout, an `APIConnectionTimeoutError` is thrown once the attempts, retries included, have all timed out.',
    ].join('\n\n');
  }

  /**
   * Writes the supported TypeScript and Node versions.
   */
  private buildRequirements(): string {
    return [
      '## Requirements',
      'TypeScript >= 4.9 is supported.',
      'Node.js 18 or later is supported. The library depends on nothing else: it uses the global `fetch`.',
    ].join('\n\n');
  }

  /**
   * Writes `const client = new Acme({ ... })` with the required options and any extra lines.
   *
   * @param model - the SDK model, for the client class and its options.
   * @param extraLines - further option lines, each already ending in a comma or comment.
   * @returns the statement, as lines joined by newlines.
   */
  private buildClientConstruction(model: ISdkModel, extraLines: readonly string[]): string {
    const optionLines = model.client.options
      .filter((option) => option.isRequired)
      .map((option) => {
        const name = this.typeScriptNamingService.toCamelCase(option.name, model.casing);
        return option.environmentVariable === null
          ? `${name}: 'My ${model.client.className} ${this.typeScriptNamingService.toTitleWords(option.name, model.casing)}',`
          : `${name}: process.env['${option.environmentVariable}'], // This is the default and can be omitted`;
      });
    const lines = [...optionLines, ...extraLines];
    return lines.length === 0
      ? `const ${exampleClientName} = new ${model.client.className}();`
      : [
          `const ${exampleClientName} = new ${model.client.className}({`,
          ...lines.map((line) => `  ${line}`),
          '});',
        ].join('\n');
  }

  /**
   * Renders a call as source text.
   *
   * @param call - the call.
   * @param optionsArgument - a per-request options argument to add after the call's own arguments.
   */
  private renderCall(call: IReadmeExampleCall, optionsArgument?: string): string {
    const args = optionsArgument === undefined ? call.args : [...call.args, optionsArgument];
    return `${call.callee}(${args.join(', ')})`;
  }

  /**
   * Wraps lines in a TypeScript code fence.
   *
   * @param lines - the code, without the fences.
   */
  private fence(lines: readonly string[]): string {
    return [typeScriptFence, ...lines, closingFence].join('\n');
  }
}
