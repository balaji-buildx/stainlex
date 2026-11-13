import type {
  IGoOptionsConfig,
  INpmPublishConfig,
  ISkippableTargetConfig,
  IStainlessConfig,
  ITargetsConfig,
} from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { npmRegistry } from '../constants/package-registries.constant.js';
import { RegistryAuthMethod } from '../enums/registry-auth-method.enum.js';

import type { IGoOptionsModel } from '../interfaces/i-go-options-model.js';
import type { IGoTargetModel } from '../interfaces/i-go-target-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IPythonHttpLimitsModel } from '../interfaces/i-python-http-limits-model.js';
import type { IPythonTargetModel } from '../interfaces/i-python-target-model.js';
import type { IRegistryPublishingModel } from '../interfaces/i-registry-publishing-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import type { ITargetPackageModel } from '../interfaces/i-target-package-model.js';

/** The targets whose `package_name` the SDK model lists in `targetPackages`. */
const packagedTargets = ['typescript', 'python', 'go'] as const satisfies ReadonlyArray<
  keyof ITargetsConfig
>;

/** The config key of the npm publish setting, where its finding is located. */
const npmPublishKey = 'targets.typescript.publish.npm';

/** The same setting as a deprecated `targets.node` config spells it, which validation renamed. */
const nodeNpmPublishKey = 'targets.node.publish.npm';

/**
 * Reads the Python and Go targets' package and options from the config (F22, F23, task 320).
 *
 * @remarks
 * Every field is filled only from the config: a key the config leaves out is `undefined` on the
 * model, and no default is applied here. A default is the target writer's to apply, once the
 * task that settles it (307 for Python, 311 for Go) has cited its evidence. A target is modelled
 * whenever it is present and not skipped, so its options are kept even without a `package_name`.
 */
export class TargetOptionModelService {
  /**
   * Builds every target's package and the Python and Go target models.
   *
   * @param context - the validated config, its document and the collector.
   * @param isNullableMapItemsDefault - whether the Go edition turns `nullable_map_items` on by
   *   default (F3, `go.2026-04-15`).
   * @returns `targetPackages` and the two models, each `null` when its target is absent or
   *   skipped.
   * @remarks
   * Raises `TypeScript/PublishingWithoutOIDC` (Warning, Stainless's own code) at
   * `targets.typescript.publish.npm` when npm publishing uses a token (F39, task 579).
   */
  buildTargets(
    context: Pick<IModelDeclarationContext, 'config' | 'configDocument' | 'collector'>,
    isNullableMapItemsDefault: boolean,
  ): Pick<ISdkModel, 'targetPackages' | 'pythonTarget' | 'goTarget'> {
    const { config } = context;
    const targetPackages = this.listTargetPackages(config);
    this.reportTokenPublishing(targetPackages, context);
    return {
      targetPackages,
      pythonTarget: this.buildPythonTarget(config),
      goTarget: this.buildGoTarget(config, isNullableMapItemsDefault),
    };
  }

  /**
   * Reads each target's `package_name`, in config order: TypeScript's (honoured since M1a) and the
   * Python and Go packages (task 320), so a target's artefacts find its package as TypeScript's do
   * (`requirePackageName`). TypeScript's registries come from `publish.npm` (task 579).
   */
  private listTargetPackages(config: IStainlessConfig): ITargetPackageModel[] {
    return Object.keys(config.targets ?? {}).flatMap((name) => {
      const target = packagedTargets.find((candidate) => candidate === name);
      const packageName = target === undefined ? undefined : config.targets?.[target]?.package_name;
      if (target === undefined || packageName === undefined) {
        return [];
      }
      const registries = target === 'typescript' ? this.readNpmPublishing(config) : [];
      return [{ target, packageName, registries }];
    });
  }

  /**
   * Reads `targets.typescript.publish.npm`: `true` or the object form publishes, with
   * `auth_method` defaulting to `access-token` (`targets/typescript.md`, the config reference,
   * retrieved 2026-10-28); `false` or absent publishes nowhere.
   *
   * @returns the npm entry, or none.
   */
  private readNpmPublishing(config: IStainlessConfig): IRegistryPublishingModel[] {
    const npm = config.targets?.typescript?.publish?.npm ?? false;
    if (npm === false) {
      return [];
    }
    return [this.toNpmPublishing(npm === true ? {} : npm)];
  }

  /**
   * Maps the object form of `publish.npm` (`{}` for `true`) to its registry entry.
   *
   * @returns the entry: a token unless `auth_method` is `oidc`, and the environment or `null`.
   */
  private toNpmPublishing(settings: INpmPublishConfig): IRegistryPublishingModel {
    return {
      registry: npmRegistry,
      authMethod:
        settings.auth_method === 'oidc' ? RegistryAuthMethod.oidc : RegistryAuthMethod.token,
      releaseEnvironment: settings.release_environment ?? null,
    };
  }

  /**
   * Raises `TypeScript/PublishingWithoutOIDC` when the npm publish uses a token.
   *
   * @param targetPackages - the packages just read.
   * @param context - the config document, which locates the finding, and the collector.
   */
  private reportTokenPublishing(
    targetPackages: readonly ITargetPackageModel[],
    context: Pick<IModelDeclarationContext, 'configDocument' | 'collector'>,
  ): void {
    const isTokenPublished = targetPackages.some(({ registries }) =>
      registries.some(({ authMethod }) => authMethod === RegistryAuthMethod.token),
    );
    if (!isTokenPublished) {
      return;
    }
    const { positions } = context.configDocument;
    context.collector.add({
      code: 'TypeScript/PublishingWithoutOIDC',
      severity: DiagnosticSeverity.warning,
      message: 'npm publishing uses an NPM_TOKEN secret, not trusted (OIDC) publishing.',
      location: {
        spec: null,
        config: positions.positionOf(npmPublishKey) ?? positions.positionOf(nodeNpmPublishKey),
        surface: null,
      },
      target: 'typescript',
      fix: `Set ${npmPublishKey}.auth_method to oidc once a trusted publisher for publish-npm.yml is set up on npm.`,
    });
  }

  /**
   * Builds the Python target model.
   *
   * @param config - the validated config.
   * @returns the model from `targets.python`, `client_settings.python` and
   *   `settings.python`, or `null` when `targets.python` is absent or skipped.
   */
  private buildPythonTarget(config: IStainlessConfig): IPythonTargetModel | null {
    const python = config.targets?.python;
    if (python === undefined || this.isSkipped(python)) {
      return null;
    }
    const options = python.options ?? {};
    return {
      target: 'python',
      packageName: python.package_name,
      projectName: python.project_name,
      useUv: options.use_uv,
      useEagerIterables: options.use_eager_iterables,
      pythonVersionRange: options.python_version_range,
      websocketsExtraName: options.websockets_extra_name,
      standardwebhooksExtraName: options.standardwebhooks_extra_name,
      licenseClassifier: config.settings?.python?.license_classifier,
      defaultHttpLimits: this.readHttpLimits(config),
    };
  }

  /**
   * Builds the Go target model.
   *
   * @param config - the validated config.
   * @param isNullableMapItemsDefault - whether the Go edition makes `nullable_map_items` default to true.
   * @returns the model from `targets.go`, or `null` when it is absent or skipped.
   */
  private buildGoTarget(
    config: IStainlessConfig,
    isNullableMapItemsDefault: boolean,
  ): IGoTargetModel | null {
    const go = config.targets?.go;
    if (go === undefined || this.isSkipped(go)) {
      return null;
    }
    return {
      target: 'go',
      packageName: go.package_name,
      modulePath: go.module_path,
      productionRepo: go.production_repo,
      ...this.readGoOptions(go.options),
      nullableMapItems:
        go.options?.nullable_map_items ?? (isNullableMapItemsDefault ? true : undefined),
    };
  }

  /**
   * Reads `client_settings.python.default_http_limits`.
   *
   * @returns the limits, or `undefined` when the config has no such block.
   */
  private readHttpLimits(config: IStainlessConfig): IPythonHttpLimitsModel | undefined {
    const limits = config.client_settings?.python?.default_http_limits;
    if (limits === undefined) {
      return undefined;
    }
    return {
      maxConnections: limits.max_connections,
      maxKeepaliveConnections: limits.max_keepalive_connections,
      keepaliveExpiry: limits.keepalive_expiry,
    };
  }

  /**
   * Reads `targets.go.options`.
   *
   * @returns every Go option the config sets; the rest are `undefined`.
   */
  private readGoOptions(options: IGoOptionsConfig = {}): IGoOptionsModel {
    return {
      goModulePathOverride: options.go_module_path_override,
      optionPackageName: options.option_package_name,
      clientName: options.client_name,
      goLanguageVersion: options.go_language_version,
      codeStyle: options.code_style,
      enableV2: options.enable_v2,
      unionPropertyGetters: options.union_property_getters,
      subtleUnionNaming: options.subtle_union_naming,
      removeParamsSuffix: options.remove_params_suffix,
      pathParamEncoding: options.path_param_encoding,
      escapeHtmlInJson: options.escape_html_in_json,
      nullableMapItems: options.nullable_map_items,
      backCompatOptionsFieldName: options.back_compat_options_field_name,
    };
  }

  /** Tells whether `skip: true` lists the target without generating it (F20). */
  private isSkipped(target: ISkippableTargetConfig): boolean {
    return target.skip === true;
  }
}
