import {
  type IMethodModel,
  type IModelDefinition,
  type IPropertyModel,
  type ISdkModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type IOutputFile,
  type IWrittenResource,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';
import { findScalarAnnotation } from '../constants/written-primitives.constant.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Writes the Python skeleton's resource modules (`resources/<name>.py`) and model modules
 * (`types/<name>.py`).
 *
 * @remarks
 * The shapes are the observed ones (`wiki/03-stainless-reference/python-output-observed-v1-2.md`,
 * topic 6, and `python-output-observed-v1.md`, topic 5), reduced to what the skeleton writes:
 * - a resource class extending `SyncAPIResource`, with `__all__`;
 * - a method taking its path parameters positionally, then a bare `*` and the fixed keyword tail
 *   `extra_headers`, `extra_query`, `extra_body` and `timeout`, the last typed
 *   `float | httpx.Timeout | None | NotGiven` (`O resources/agencies_with_coverage.py:50@b90fe1f`);
 *   each path parameter guarded by a
 *   non-empty check raising `ValueError` (its wording is stainlex's own: the observed message is not
 *   recorded, UNCONFIRMED), then substituted into an f-string path, the form of the
 *   older stock vintage I (the newer `path_template` helper is M5, part 1, drift row 3); the call
 *   `self._get(path, options=make_request_options(...), cast_to=Model)`;
 * - a model class extending `BaseModel`, a required field as `name: T` and an optional one as
 *   `name: Optional[T] = None`.
 *
 * Docstrings and the `with_raw_response` and `with_streaming_response` wrappers are not written
 * yet (M5).
 */
export class ResourceFileService {
  /**
   * @param pythonLayoutService - names the package and the model files.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly pythonNamingService: PythonNamingService,
  ) {}

  /**
   * Builds one resource's module.
   *
   * @param model - the SDK model, inside the skeleton's scope.
   * @param location - the resource, its class name and its file.
   * @returns the file, unformatted and without its header.
   */
  buildResourceFile(model: ISdkModel, location: IWrittenResource): IOutputFile {
    const methods = this.pythonLayoutService.listWrittenMethods(location.resource.methods);
    const responseModelNames = [
      ...new Set(methods.map((method) => this.requireResponseModelName(method))),
    ];
    const content = [
      'from __future__ import annotations',
      '',
      'from typing import Optional',
      '',
      'import httpx',
      '',
      'from .._types import Body, Query, Headers, NotGiven, not_given',
      'from .._resource import SyncAPIResource',
      'from .._base_client import make_request_options',
      ...responseModelNames.map((name) => `from ..${this.toModelModule(name)} import ${name}`),
      '',
      `__all__ = [${JSON.stringify(location.className)}]`,
      '',
      '',
      `class ${location.className}(SyncAPIResource):`,
      ...(methods.length === 0
        ? ['    pass']
        : methods.flatMap((method) => this.renderMethod(method))),
      '',
    ].join('\n');
    return { path: location.filePath, content };
  }

  /**
   * Builds one model's module.
   *
   * @param model - the SDK model, inside the skeleton's scope.
   * @param definition - the model.
   * @returns the file, unformatted and without its header.
   */
  buildModelFile(model: ISdkModel, definition: IModelDefinition): IOutputFile {
    const packageName = this.pythonLayoutService.requirePackageName(model);
    const fields = definition.properties.map((property) => this.renderField(property));
    const content = [
      'from typing import Optional',
      '',
      'from .._models import BaseModel',
      '',
      `__all__ = [${JSON.stringify(definition.name)}]`,
      '',
      '',
      `class ${definition.name}(BaseModel):`,
      ...(fields.length === 0 ? ['    pass'] : fields),
      '',
    ].join('\n');
    return {
      path: `src/${packageName}/${this.pythonLayoutService.toModelFilePath(definition.name)}`,
      content,
    };
  }

  /** One method: the guard of each path parameter, then the GET. */
  private renderMethod(method: IMethodModel): string[] {
    const parameterNames = method.parameters.map(({ name }) => name);
    const path = method.path.replace(/\{([^}]+)\}/g, (_, wireName: string) => {
      const parameter = method.parameters.find((candidate) => candidate.wireName === wireName);
      return `{${parameter?.name ?? wireName}}`;
    });
    const responseModelName = this.requireResponseModelName(method);
    return [
      '',
      `    def ${method.name}(`,
      '        self,',
      ...parameterNames.map((name) => `        ${name}: str,`),
      '        *,',
      '        # Extra request parameters, for anything the arguments above do not cover.',
      '        extra_headers: Optional[Headers] = None,',
      '        extra_query: Optional[Query] = None,',
      '        extra_body: Optional[Body] = None,',
      '        timeout: float | httpx.Timeout | None | NotGiven = not_given,',
      `    ) -> ${responseModelName}:`,
      ...parameterNames.flatMap((name) => [
        `        if not ${name}:`,
        `            raise ValueError(f${JSON.stringify(`${name} must be a non-empty string, not {${name}!r}`)})`,
      ]),
      '        return self._get(',
      `            f${JSON.stringify(path)},`,
      '            options=make_request_options(',
      '                extra_headers=extra_headers, extra_query=extra_query, extra_body=extra_body, timeout=timeout',
      '            ),',
      `            cast_to=${responseModelName},`,
      '        )',
    ];
  }

  /** One field: required as `name: T`, optional as `name: Optional[T] = None`. */
  private renderField(property: IPropertyModel): string {
    const annotation = findScalarAnnotation(property.type) ?? 'object';
    return property.isRequired
      ? `    ${property.wireName}: ${annotation}`
      : `    ${property.wireName}: Optional[${annotation}] = None`;
  }

  /** The module a model is imported from, relative to the package: `types.<snake_case>`. */
  private toModelModule(modelName: string): string {
    return `types.${this.pythonNamingService.toModuleName(modelName)}`;
  }

  /**
   * The name of the declared model a method returns.
   *
   * @throws UnwritableSdkModelException, as an internal guard: the scope check refuses any other
   *   response first.
   */
  private requireResponseModelName(method: IMethodModel): string {
    const { responseType } = method;
    if (responseType?.kind !== TypeReferenceKind.model) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        `method ${method.name}`,
        'a response that is not a declared model',
      );
    }
    return responseType.name;
  }
}
