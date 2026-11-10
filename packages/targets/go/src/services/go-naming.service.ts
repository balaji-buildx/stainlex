import type {
  IClientOptionModel,
  ICasingModel,
  IEnvironmentModel,
  ModelNamingService,
} from '@stainlex/sdk-model';

import { goMethodNameOverrides } from '../constants/go-method-names.constant.js';

/**
 * Names everything the Go writer declares, with the SDK model's casing, so every Go name and every
 * other target's name of the same thing come from one set of initialisms and overrides.
 *
 * @remarks
 * Exported names are PascalCase with the casing's initialisms upper-cased (`api_key` gives `APIKey`,
 * `card_id` gives `CardID`), as go-output-observed-v1 records ("Naming"); a local name is camelCase
 * (`cardID`). The observed initialism list is a closed set and UNCONFIRMED in full, so the casing's
 * own list is used.
 */
export class GoNamingService {
  /**
   * @param modelNamingService - the SDK model's namer, which owns casing and singularising.
   */
  constructor(private readonly modelNamingService: ModelNamingService) {}

  /**
   * Names an exported identifier: a field, a type or an option.
   *
   * @param name - a snake_case name, for example `api_key`.
   * @param casing - the SDK model's casing.
   * @returns the PascalCase name, `APIKey`.
   */
  toExportedName(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toPascalCase(name, casing);
  }

  /**
   * Names a local identifier, such as a method's positional argument.
   *
   * @param name - a snake_case name, for example `card_id`.
   * @param casing - the SDK model's casing.
   * @returns the camelCase name, `cardID`.
   */
  toLocalName(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toCamelCase(name, casing);
  }

  /**
   * Writes a name as capitalised words, for prose.
   *
   * @param name - a snake_case name, for example `api_key`.
   * @param casing - the SDK model's casing.
   * @returns `API Key`.
   */
  toTitleWords(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toCapitalWords(name, casing);
  }

  /**
   * Names a resource's type prefix: its name singular and PascalCase (`cards` gives `Card`), as
   * `ImageService` and `ImageNewParams` are named for `images` (H:image.go:42@8dd4897).
   *
   * @param resourceName - the resource's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns the prefix.
   */
  toResourceTypePrefix(resourceName: string, casing: ICasingModel): string {
    return this.modelNamingService.resolveTypePrefix([resourceName], false, false, casing);
  }

  /**
   * Names a resource's service type, `<Prefix>Service` (H:health.go:22@8dd4897).
   *
   * @param resourceName - the resource's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns for example `CardService`.
   */
  toServiceName(resourceName: string, casing: ICasingModel): string {
    return `${this.toResourceTypePrefix(resourceName, casing)}Service`;
  }

  /**
   * Names a resource's source file: its type prefix lower-cased, `.go` (`card.go`;
   * go-output-observed-v1, "Repository layout").
   *
   * @param resourceName - the resource's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns the file's path from the SDK's root.
   */
  toResourceFilePath(resourceName: string, casing: ICasingModel): string {
    return `${this.toResourceTypePrefix(resourceName, casing).toLowerCase()}.go`;
  }

  /**
   * Names a method: `create` is `New`, any other name PascalCase (see `goMethodNameOverrides`).
   *
   * @param methodName - the method's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns the method's Go name.
   */
  toMethodName(methodName: string, casing: ICasingModel): string {
    return goMethodNameOverrides.get(methodName) ?? this.toExportedName(methodName, casing);
  }

  /**
   * Names a method's params type, `<Prefix><Method>Params`, after the Go method name
   * (`ImageNewParams`, H:image.go:148@8dd4897).
   *
   * @param resourceName - the resource's snake_case config name.
   * @param methodName - the method's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns for example `CardNewParams`.
   */
  toParamsTypeName(resourceName: string, methodName: string, casing: ICasingModel): string {
    const prefix = this.toResourceTypePrefix(resourceName, casing);
    return `${prefix}${this.toMethodName(methodName, casing)}Params`;
  }

  /**
   * Names the option function that sets a client option, `With<Option>` (H:option/requestoption.go:270@8dd4897).
   *
   * @param option - the client option.
   * @param casing - the SDK model's casing.
   * @returns for example `WithAPIKey`.
   */
  toOptionFunctionName(option: IClientOptionModel, casing: ICasingModel): string {
    return `With${this.toExportedName(option.name, casing)}`;
  }

  /**
   * Names the option function that selects an environment, `WithEnvironment<Name>`
   * (H:option/requestoption.go:265@8dd4897).
   *
   * @param environment - the environment.
   * @param casing - the SDK model's casing.
   * @returns for example `WithEnvironmentProduction`.
   */
  toEnvironmentFunctionName(environment: IEnvironmentModel, casing: ICasingModel): string {
    return `WithEnvironment${this.toExportedName(environment.name, casing)}`;
  }
}
