import { pythonImports } from '../constants/python-imports.constant.js';
import type { IPythonCodeBlock } from '../interfaces/i-python-code-block.js';
import type { IPythonImport } from '../interfaces/i-python-import.js';
import type { IResourceClassNames } from '../interfaces/i-resource-class-names.js';

/**
 * Writes a resource's `with_raw_response` and `with_streaming_response` wrappers: the two cached
 * properties of each resource class, and the four wrapper classes that close the module.
 *
 * @remarks
 * The shapes are the observed stock ones, I and O agreeing
 * (`wiki/03-stainless-reference/python-output-observed-v1-2.md`, topic 6):
 * - each resource class has `with_raw_response` and `with_streaming_response`, cached properties that
 *   build the wrapper from the resource (`O resources/agency.py:24-41,78-95@b90fe1f`,
 *   `I resources/embeddings.py:28-45@12b6674`);
 * - each wrapper class keeps the resource as `self._<resource>` and assigns each method through
 *   `to_raw_response_wrapper`, `to_streamed_response_wrapper` or their `async_` forms, from `_response`
 *   (`O resources/agency.py:131-164@b90fe1f`, `I resources/embeddings.py:213-246@12b6674`; A's
 *   `_legacy_response` form is A-only, topic 6). A wrapper's argument list ends with a comma, as
 *   observed, so the formatter keeps one argument per line.
 *
 * The properties' docstrings, which point at README anchors, are not written yet (task 432).
 */
export class ResourceWrapperService {
  /**
   * Writes the two cached properties of one resource class.
   *
   * @param classNames - the resource's six class names.
   * @param isAsync - whether the properties are the async twin's.
   * @returns the properties, indented as class members, and their imports.
   */
  renderWrapperProperties(classNames: IResourceClassNames, isAsync: boolean): IPythonCodeBlock {
    const properties: ReadonlyArray<[string, string]> = [
      ['with_raw_response', isAsync ? classNames.asyncRawResponse : classNames.rawResponse],
      [
        'with_streaming_response',
        isAsync ? classNames.asyncStreamingResponse : classNames.streamingResponse,
      ],
    ];
    return {
      lines: properties.flatMap(([propertyName, wrapperName], index) => [
        ...(index === 0 ? [] : ['']),
        '    @cached_property',
        `    def ${propertyName}(self) -> ${wrapperName}:`,
        `        return ${wrapperName}(self)`,
      ]),
      imports: [pythonImports.cachedProperty],
    };
  }

  /**
   * Writes the four wrapper classes, in the observed order: raw, async raw, streamed, async
   * streamed.
   *
   * @param resourceName - the resource's Python name, which the wrapped resource is kept under.
   * @param classNames - the resource's six class names.
   * @param methodNames - the Python names of the methods, in class order.
   * @returns one block per class.
   */
  renderWrapperClasses(
    resourceName: string,
    classNames: IResourceClassNames,
    methodNames: readonly string[],
  ): IPythonCodeBlock[] {
    const wrappers: ReadonlyArray<[string, string, IPythonImport]> = [
      [classNames.rawResponse, classNames.sync, pythonImports.toRawResponseWrapper],
      [classNames.asyncRawResponse, classNames.async, pythonImports.asyncToRawResponseWrapper],
      [classNames.streamingResponse, classNames.sync, pythonImports.toStreamedResponseWrapper],
      [
        classNames.asyncStreamingResponse,
        classNames.async,
        pythonImports.asyncToStreamedResponseWrapper,
      ],
    ];
    return wrappers.map(([wrapperName, resourceClassName, wrapperFunction]) => ({
      lines: [
        `class ${wrapperName}:`,
        `    def __init__(self, ${resourceName}: ${resourceClassName}) -> None:`,
        `        self._${resourceName} = ${resourceName}`,
        ...methodNames.flatMap((methodName) => [
          '',
          `        self.${methodName} = ${wrapperFunction.name}(`,
          `            ${resourceName}.${methodName},`,
          '        )',
        ]),
      ],
      imports: methodNames.length === 0 ? [] : [wrapperFunction],
    }));
  }
}
