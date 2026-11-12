import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { IEndpointTestFileLayout } from '../interfaces/i-endpoint-test-file-layout.js';
import { toBaseClassName, treeShakableModuleName } from './tree-shaking.constant.js';

/** The tests' client, built as a user builds one. */
const clientVariable = 'client';

/** The client `createClient` builds with only the tested resource. */
const partialClientVariable = 'partialClient';

/** The function that runs the tests against the client it is given. */
const runTestsFunction = 'runTests';

/**
 * Writes the options a client is built with, one per line.
 *
 * @param layout - the file's layout.
 * @param extraLines - lines after the options.
 * @returns the lines, as a block.
 */
const renderOptions = (layout: IEndpointTestFileLayout, extraLines: readonly string[]): string =>
  [...layout.optionLines, ...extraLines].join('\n');

/**
 * Writes the type of a client that has one resource, from the client property path that reaches it:
 * `{ characters: BaseCharacters }`, or `{ teams: { logo: BaseLogo } }` for a sub-resource. The nested
 * form is `createClient`'s own result type for a sub-resource (`FromDeepEntry`,
 * `src/tree-shakable.ts:67-80@e335bef`); no pinned test shows one, UNCONFIRMED.
 */
const renderResourceStructure = (resource: IResourceLocation): string =>
  resource.propertyPath.reduceRight(
    (structure, property) => `{ ${property}: ${structure} }`,
    toBaseClassName(resource.className),
  );

/**
 * Writes an endpoint test file's text around its tests. A file of a resource under tree shaking runs
 * its tests twice, against the full client and against `createClient({ resources: [Base<Resource>] })`,
 * the second under a title ending ` (tree shakable, base)`
 * (`tests/api-resources/characters.test.ts:1-19,146-157@e335bef`). The base class is imported from the
 * package's subpath, as the SDK's own tests import it.
 *
 * @param layout - what surrounds the tests.
 * @returns the file, unformatted and without the generated-file header.
 */
export function renderEndpointTestFile(layout: IEndpointTestFileLayout): string {
  const { packageName, className, treeShakableResource } = layout;
  const clientImport = layout.isToFileImported
    ? `import ${className}, { toFile } from '${packageName}';`
    : `import ${className} from '${packageName}';`;
  const clientConstant = `const ${clientVariable} = new ${className}({\n${renderOptions(layout, [])}\n});`;
  if (treeShakableResource === null) {
    return [
      clientImport,
      '',
      clientConstant,
      '',
      `describe('${layout.title}', () => {`,
      layout.tests,
      '});',
      '',
    ].join('\n');
  }
  const baseClassName = toBaseClassName(treeShakableResource.className);
  const resourceModule = treeShakableResource.filePath.replace(/^src\//, '').replace(/\.ts$/, '');
  return [
    `import { ${baseClassName} } from '${packageName}/${resourceModule}';`,
    '',
    clientImport,
    `import { createClient, type Partial${className} } from '${packageName}/${treeShakableModuleName}';`,
    '',
    clientConstant,
    '',
    `const ${partialClientVariable} = createClient({\n${renderOptions(layout, [`resources: [${baseClassName}],`])}\n});`,
    '',
    `const ${runTestsFunction} = (${clientVariable}: Partial${className}<${renderResourceStructure(treeShakableResource)}>) => {`,
    layout.tests,
    '};',
    `describe('${layout.title}', () => ${runTestsFunction}(${clientVariable}));`,
    `describe('${layout.title} (tree shakable, base)', () => ${runTestsFunction}(${partialClientVariable}));`,
    '',
  ].join('\n');
}
