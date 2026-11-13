/** The target name the Python writer, profile and driver answer to (F22). */
export const pythonTarget = 'python';

/** What opens a comment line in a Python source file. */
export const pythonCommentMarker = '#';

/**
 * Who writes what the Python skeleton refuses: the Python writer's build-out (F22, M5). Unconfirmed
 * name.
 */
export const pythonSkeletonOwner = 'F22 (M5)';

/**
 * Who owns the Python shapes with no instance to write from: phase 3, re-checked on new evidence
 * (M5 task 416, ON-49).
 */
export const pythonPhase3Owner = 'phase 3, re-check on new evidence';

/**
 * `requires-python` when `targets.python.options.python_version_range` is unset: `>= 3.9` in all three
 * observed SDKs (`A pyproject.toml@40155da`, same in I and O; F22's update of 2026-11-10).
 */
export const defaultRequiresPython = '>= 3.9';
