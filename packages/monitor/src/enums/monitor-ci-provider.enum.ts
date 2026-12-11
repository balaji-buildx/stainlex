/**
 * The CI system `monitor init --ci` writes a scheduled workflow for (F48, design §3.4, appendix §G).
 */
export enum MonitorCiProvider {
  /** A GitHub Actions workflow, `.github/workflows/stainlex-monitor.yml`. */
  github = 'github',
  /** A GitLab CI job to paste into `.gitlab-ci.yml`. */
  gitlab = 'gitlab',
}
