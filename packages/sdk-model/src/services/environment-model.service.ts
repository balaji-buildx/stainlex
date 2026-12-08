import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import type { IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IEnvironmentModel } from '../interfaces/i-environment-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';

/** A `{var}` of an environment URL template, its name captured. */
const serverVariablePattern = /\{([^{}]*)\}/g;

/** What each `{var}` is replaced with before an environment URL is parsed. */
const serverVariableStandIn = 'x';

/**
 * Builds the environments of the SDK model from `environments`, and checks each URL template
 * (F10 target contracts 3 and 5).
 *
 * @remarks
 * Split out of `ClientModelService` in M2a task 25, when the environments gained their checks. Each
 * environment keeps its URL as written, `{var}` placeholders included: a target writer fills them at
 * construction from the options whose `server_variable` names them. The checks, each located at
 * `environments.<name>`:
 * - a `{var}` that no option's `server_variable` fills is `Environment/InvalidURL` (Error), because
 *   the template could never be filled (ruling N7, D82; UNCONFIRMED against Stainless);
 * - a URL starting `//` is `Environment/ProtocolRelativeURL` (Note), and is kept;
 * - any other URL that does not parse once each `{var}` is replaced by `x` is
 *   `Environment/InvalidURL` (Error).
 *
 * Both codes and their severities come from the Stainless diagnostics reference (S9); the messages
 * are stainlex's own.
 */
export class EnvironmentModelService {
  /**
   * @param keyPathService - writes the key path a finding sits on.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Builds every environment, in the config's source order, and reports each URL template that is
   * not valid.
   *
   * @param context - the validated config, its key order and positions, and the collector.
   * @param options - the client options, whose `serverVariable`s fill the templates.
   * @returns the environments. None when the config has no `environments`: the SDK then requires a
   *   base URL at construction (ruling M2-Q13, D79).
   */
  buildEnvironments(
    context: ISdkModelBuildContext,
    options: readonly IClientOptionModel[],
  ): IEnvironmentModel[] {
    const environments = context.config.environments ?? {};
    const filledVariables = new Set(options.flatMap(({ serverVariable }) => serverVariable ?? []));
    return context.keyOrder.listChildNames(['environments']).flatMap((name) => {
      const baseUrl = environments[name];
      if (baseUrl === undefined) {
        return [];
      }
      this.reportInvalidUrl({ name, baseUrl }, filledVariables, context);
      return [{ name, baseUrl }];
    });
  }

  /**
   * Reports an environment URL that cannot be filled, is protocol-relative, or does not parse, at
   * most once each, in that order.
   *
   * @param environment - the environment, its URL as written.
   * @param filledVariables - the `{var}` names some option's `server_variable` fills.
   * @param context - the config positions and the collector, which receives one of:
   *   `Environment/InvalidURL` (Error) naming each unfilled `{var}` (ruling N7);
   *   `Environment/ProtocolRelativeURL` (Note) for a URL starting `//`, which is not parsed, since
   *   the TypeScript writer refuses it (ruling OD-21); or `Environment/InvalidURL` (Error) for a URL
   *   that does not parse once each `{var}` is `x`.
   */
  private reportInvalidUrl(
    environment: IEnvironmentModel,
    filledVariables: ReadonlySet<string>,
    context: ISdkModelBuildContext,
  ): void {
    const { name, baseUrl } = environment;
    const keyPath = this.keyPathService.format(['environments', name]);
    const location = {
      spec: null,
      config: context.configDocument.positions.positionOf(keyPath),
      surface: null,
    };
    const unfilled = [...baseUrl.matchAll(serverVariablePattern)]
      .map((match) => match[0])
      .filter((variable) => !filledVariables.has(variable.slice(1, -1)));
    if (unfilled.length > 0) {
      context.collector.add({
        code: 'Environment/InvalidURL',
        severity: DiagnosticSeverity.error,
        message: `${keyPath}: ${baseUrl} has ${[...new Set(unfilled)].join(', ')}, which no client option fills.`,
        location,
        target: null,
        fix: `Add a client option with server_variable naming each placeholder, or remove it from ${keyPath}.`,
      });
      return;
    }
    if (baseUrl.startsWith('//')) {
      context.collector.add({
        code: 'Environment/ProtocolRelativeURL',
        severity: DiagnosticSeverity.note,
        message: `${keyPath}: ${baseUrl} is protocol-relative, so it has no scheme of its own.`,
        location,
        target: null,
        fix: `Start ${keyPath} with https:// or http://.`,
      });
      return;
    }
    if (!URL.canParse(baseUrl.replace(serverVariablePattern, serverVariableStandIn))) {
      context.collector.add({
        code: 'Environment/InvalidURL',
        severity: DiagnosticSeverity.error,
        message: `${keyPath}: ${baseUrl} is not a valid URL.`,
        location,
        target: null,
        fix: `Give ${keyPath} an absolute URL, such as https://api.example.com.`,
      });
    }
  }
}
