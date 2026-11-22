import type { ISdkModel } from '@stainlex/sdk-model';
import type { IWrittenResource } from '@stainlex/writer-kit';

import { clientWrapperKinds } from '../constants/client-wrapper-kinds.constant.js';
import type { IClientFlavour } from '../interfaces/i-client-flavour.js';
import type { IClientWrapperKind } from '../interfaces/i-client-wrapper-kind.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Writes the client's `with_raw_response` and `with_streaming_response` properties and the wrapper
 * classes behind them, which hand out each resource's wrapper (`I _client.py:128-135,439-583@12b6674`).
 *
 * @remarks
 * A wrapper class holds the client and gives, per resource, a cached property that imports the
 * resource's wrapper class in its body and builds it from the client's own resource. The module
 * annotation names the wrapper through the resource's module, which `_client.py` imports under
 * `TYPE_CHECKING` (`I _client.py:34@12b6674`).
 */
export class ClientWrapperService {
  /**
   * @param pythonNamingService - names a resource's wrapper classes.
   */
  constructor(private readonly pythonNamingService: PythonNamingService) {}

  /**
   * The `with_raw_response` and `with_streaming_response` properties of a client class.
   *
   * @param model - the SDK model.
   * @param flavour - the class's side of the wire.
   * @returns the lines, indented as class members.
   */
  renderWithProperties(model: ISdkModel, flavour: IClientFlavour): string[] {
    return clientWrapperKinds.flatMap((kind) => {
      const wrapperName = this.toWrapperName(model, flavour, kind);
      return [
        '    @cached_property',
        `    def ${kind.propertyName}(self) -> ${wrapperName}:`,
        `        return ${wrapperName}(self)`,
        '',
      ];
    });
  }

  /**
   * One wrapper class of a client class. The file writes the raw kind for the sync then the async
   * class, then the streamed kind for both (`I _client.py:440,477,514,551@12b6674`).
   *
   * @param model - the SDK model.
   * @param resources - the written resources.
   * @param flavour - the class's side of the wire.
   * @param kind - the raw or the streamed wrapper.
   * @returns the lines.
   */
  renderWrapperClass(
    model: ISdkModel,
    resources: readonly IWrittenResource[],
    flavour: IClientFlavour,
    kind: IClientWrapperKind,
  ): string[] {
    const clientName = `${flavour.classNamePrefix}${model.client.className}`;
    return [
      `class ${this.toWrapperName(model, flavour, kind)}:`,
      `    _client: ${clientName}`,
      '',
      `    def __init__(self, client: ${clientName}) -> None:`,
      '        self._client = client',
      '',
      ...resources.flatMap((location) =>
        this.renderResourceProperty(model, location, flavour, kind),
      ),
      '',
    ];
  }

  /** The wrapper's class name: the client's, then `WithRawResponse` or `WithStreamedResponse`. */
  private toWrapperName(
    model: ISdkModel,
    flavour: IClientFlavour,
    kind: IClientWrapperKind,
  ): string {
    return `${flavour.classNamePrefix}${model.client.className}${kind.classNameSuffix}`;
  }

  /**
   * One resource's wrapper, imported in the property's body and built from the client's resource.
   * The property takes the resource's last Python segment and the import its per-segment package
   * path (`propertyPath`), so neither depends on the resource being top-level (task 476 review M-3).
   */
  private renderResourceProperty(
    model: ISdkModel,
    { resource, propertyPath }: IWrittenResource,
    flavour: IClientFlavour,
    kind: IClientWrapperKind,
  ): string[] {
    const resourceName = propertyPath.at(-1) ?? '';
    const classNames = this.pythonNamingService.toResourceClassNames(resource.name, model.casing);
    const wrapperClass =
      classNames[flavour.isAsync ? kind.asyncResourceClassKey : kind.syncResourceClassKey];
    return [
      '    @cached_property',
      `    def ${resourceName}(self) -> ${resourceName}.${wrapperClass}:`,
      `        from ${['.resources', ...propertyPath].join('.')} import ${wrapperClass}`,
      '',
      `        return ${wrapperClass}(self._client.${resourceName})`,
      '',
    ];
  }
}
