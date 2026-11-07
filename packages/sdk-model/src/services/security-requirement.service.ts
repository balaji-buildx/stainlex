import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import type { IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { ISecurityRequirementModel } from '../interfaces/i-security-requirement-model.js';

/**
 * Reads the security alternatives against the client options that supply their credentials (F11):
 * reports a required option the alternatives do not all need, and names the options a generated
 * test can supply (P12-c, M2-Q17).
 */
export class SecurityRequirementService {
  /**
   * @param keyPathService - writes the config key path a finding names and locates it.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Reports `ClientOpt/UnnecessarilyRequired` (Warning) at `client_settings.opts.<name>` for each
   * option that is required and names a scheme that at least one alternative lacks, so `{}` beside
   * a key raises it for the key's option.
   *
   * @param options - the client options, in source order.
   * @param alternatives - every alternative of the effective root list and of each written
   *   operation's effective security; `{}` is an empty alternative.
   * @param context - the config, its positions and the collector.
   * @remarks
   * It is raised whatever the edition. When Stainless raises it is UNCONFIRMED: the specification
   * (S9) names only the code, so this is the brief's reading (M2-Q17). An operation whose own
   * `security` is `[]` contributes no alternative, so it raises nothing for any option, although
   * `[{}]` does; whether `[]` should count as a missing alternative is UNCONFIRMED.
   */
  reportUnnecessarilyRequired(
    options: readonly IClientOptionModel[],
    alternatives: ReadonlyArray<readonly ISecurityRequirementModel[]>,
    context: IModelDeclarationContext,
  ): void {
    for (const { name, securitySchemeName, isRequired } of options) {
      if (!isRequired || securitySchemeName === null) {
        continue;
      }
      const isMissingFromAnAlternative = alternatives.some(
        (alternative) => !alternative.some(({ schemeName }) => schemeName === securitySchemeName),
      );
      if (!isMissingFromAnAlternative) {
        continue;
      }
      const tokens = ['client_settings', 'opts', name];
      context.collector.add({
        code: 'ClientOpt/UnnecessarilyRequired',
        severity: DiagnosticSeverity.warning,
        message: `${this.keyPathService.format(tokens)} is required, but ${securitySchemeName} is missing from at least one security alternative, so a client that needs no credential cannot be built without it.`,
        location: this.keyPathService.locateConfigKey(context.configDocument, tokens),
        target: null,
        fix: `Set nullable: true on ${name}.`,
      });
    }
  }

  /**
   * Names the options of the first alternative whose every scheme some option supplies, nullable or
   * not, in the options' source order.
   *
   * @param options - the client options, in source order.
   * @param alternatives - the root list's alternatives first, then each written operation's, in
   *   source order. An empty alternative (`{}`) is skipped.
   * @returns the option names; empty when no alternative qualifies.
   */
  selectTestCredentialOptions(
    options: readonly IClientOptionModel[],
    alternatives: ReadonlyArray<readonly ISecurityRequirementModel[]>,
  ): string[] {
    for (const alternative of alternatives) {
      const schemeNames = new Set(alternative.map(({ schemeName }) => schemeName));
      const isSuppliable = [...schemeNames].every((schemeName) =>
        options.some((option) => option.securitySchemeName === schemeName),
      );
      if (schemeNames.size > 0 && isSuppliable) {
        return options
          .filter(
            ({ securitySchemeName }) =>
              securitySchemeName !== null && schemeNames.has(securitySchemeName),
          )
          .map(({ name }) => name);
      }
    }
    return [];
  }

  /**
   * Stamps `isSetInTestClient` on every option: the one place that decides which options the
   * generated test client sets (F35, M2c tasks 122 and 125).
   *
   * @param options - the built options.
   * @param testCredentialOptionNames - the options of the first suppliable security alternative.
   * @returns the options, each set when it is required, `required_in_tests` or a test credential.
   */
  stampTestClientOptions(
    options: readonly IClientOptionModel[],
    testCredentialOptionNames: readonly string[],
  ): IClientOptionModel[] {
    return options.map((option) => ({
      ...option,
      isSetInTestClient:
        option.isRequired ||
        option.isRequiredInTests ||
        testCredentialOptionNames.includes(option.name),
    }));
  }
}
