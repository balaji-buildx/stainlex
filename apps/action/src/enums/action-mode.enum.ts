/**
 * What one run of the action does (F40; M6 design §3.2.9). Each mode has its own sub-action
 * directory, and the entry file's directory names the mode, so a workflow's `uses:` line alone picks
 * it.
 */
export enum ActionMode {
  /** On a push: build, integrate and push. */
  build = 'build',
  /**
   * On a push to the base branch: `merge` when the pushed commit is a merged pull request with a
   * preview comment, else `build`, so one workflow owns the push (F40, task 589).
   */
  push = 'push',
  /** On a pull request: build base and head, diff them and write the preview comment. */
  preview = 'preview',
  /** After a preview's pull request merges: rebuild and integrate with the edited messages. */
  merge = 'merge',
  /**
   * In the privileged `workflow_run` job after a preview: validate the downloaded comment document
   * and post it, never checking out or running the pull request's code (F40 "Safety", task 589).
   */
  comment = 'comment',
  /** On a schedule: fetch the spec URL and open a spec pull request when it changed. */
  sync = 'sync',
  /** In the SDK repository: keep the release pull request current, then tag and release. */
  release = 'release',
}
