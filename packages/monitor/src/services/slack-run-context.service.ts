import {
  ciFlagOn,
  githubRunVariables,
  gitlabRunVariables,
  hostLabelVariables,
  runnerLabels,
} from '../constants/monitor-run-links.constant.js';
import { MonitorNotifyMode } from '../enums/monitor-notify-mode.enum.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorRunRequest } from '../interfaces/i-monitor-run-request.js';
import type { IRedactionSet } from '../interfaces/i-redaction-set.js';
import type { ISlackRoute } from '../interfaces/i-slack-route.js';
import type { ISlackRunLinks } from '../interfaces/i-slack-run-links.js';

/**
 * Builds what `SlackMessageService.render` and the HTML run report read besides the run report: the Slack routes
 * and the run's links (F48, design §6, appendix 2 §J.5, the 2026-12-11 card layout and "View full run" notes).
 *
 * @remarks
 * Pure: every CI fact comes from the environment core passes in, never from `process.env`.
 */
export class SlackRunContextService {
  /**
   * Groups the checks that post to Slack by webhook (appendix 2 §J.5).
   *
   * @param checks - the run's selected checks.
   * @returns one route per distinct `slack.webhook`, sorted by reference; each lists its checks by name, with their
   *   `notify` (default `failures`).
   */
  buildRoutes(checks: readonly ILoadedCheck[]): ISlackRoute[] {
    const byWebhook = new Map<string, ILoadedCheck[]>();
    for (const check of checks) {
      const webhook = check.file.slack?.webhook;
      if (webhook !== undefined) {
        byWebhook.set(webhook, [...(byWebhook.get(webhook) ?? []), check]);
      }
    }
    return [...byWebhook.keys()].sort(this.compareText).map((webhookReference) => {
      const routed = [...(byWebhook.get(webhookReference) ?? [])].sort((left, right) =>
        this.compareText(left.file.name, right.file.name),
      );
      return {
        webhookReference,
        checkNames: routed.map((check) => check.file.name),
        notifyModes: routed.map((check) => check.file.notify ?? MonitorNotifyMode.failures),
      };
    });
  }

  /**
   * Resolves the run's links, runner and environment from the environment map.
   *
   * @param request - the run's request: its environment map, `--environment` and report path.
   * @param checks - the run's selected checks, whose own environment names the run's when they share one.
   * @param redactionSet - the run's secrets, removed from every value the message or report shows.
   * @returns `viewRunUrl` from GitHub's `<server>/<repo>/actions/runs/<id>` or GitLab's `<job>/artifacts/browse`,
   *   else `null`; `editCheckBaseUrl` from the commit's tree on the same host, else `null`; the report path; the
   *   runner label; and `--environment`, else the one environment every selected check names, else `null`.
   */
  resolveLinks(
    request: IMonitorRunRequest,
    checks: readonly ILoadedCheck[],
    redactionSet: IRedactionSet,
  ): ISlackRunLinks {
    const environment = request.environment;
    const read = (name: string): string => environment[name] ?? '';
    const githubRepositoryUrl = this.joinIfAll([
      read(githubRunVariables.serverUrl),
      read(githubRunVariables.repository),
    ]);
    const gitlabJobUrl = read(gitlabRunVariables.jobUrl);
    const githubRunUrl = this.joinIfAll([
      githubRepositoryUrl ?? '',
      'actions/runs',
      read(githubRunVariables.runId),
    ]);
    return {
      viewRunUrl: githubRunUrl ?? (gitlabJobUrl === '' ? null : `${gitlabJobUrl}/artifacts/browse`),
      editCheckBaseUrl:
        this.joinIfAll([githubRepositoryUrl ?? '', 'blob', read(githubRunVariables.commitSha)]) ??
        this.joinIfAll([
          read(gitlabRunVariables.projectUrl),
          '-/blob',
          read(gitlabRunVariables.commitSha),
        ]),
      reportPath: request.reportPath,
      runnerLabel: this.resolveRunnerLabel(environment),
      environmentName: request.environmentName ?? this.resolveSharedEnvironment(checks),
      redactionSet,
    };
  }

  /** `GitHub Actions`, `GitLab CI`, else the host's name from the environment, else `local`. */
  private resolveRunnerLabel(environment: Readonly<Record<string, string>>): string {
    if (environment[githubRunVariables.isActions] === ciFlagOn) {
      return runnerLabels.github;
    }
    if (environment[gitlabRunVariables.isCi] === ciFlagOn) {
      return runnerLabels.gitlab;
    }
    const hostVariable = hostLabelVariables.find((name) => (environment[name] ?? '') !== '');
    return hostVariable === undefined
      ? runnerLabels.unknownHost
      : (environment[hostVariable] ?? '');
  }

  /** The environment every check names, when they all name the same one; else `null`. */
  private resolveSharedEnvironment(checks: readonly ILoadedCheck[]): string | null {
    const names = new Set(checks.map((check) => check.file.environment ?? null));
    const [only] = names;
    return names.size === 1 ? (only ?? null) : null;
  }

  /** The parts joined by `/`, or `null` when any part is empty. */
  private joinIfAll(parts: readonly string[]): string | null {
    return parts.every((part) => part !== '') ? parts.join('/') : null;
  }

  /** Code-unit order, so the routes never depend on the host's locale. */
  private readonly compareText = (left: string, right: string): number => {
    if (left === right) {
      return 0;
    }
    return left < right ? -1 : 1;
  };
}
