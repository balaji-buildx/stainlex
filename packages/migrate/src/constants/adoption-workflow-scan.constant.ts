/** The code `adopt`'s workflow step raises for a hosted name in custom code (M7 design §3.3, step 8). */
export const hostedReferenceCode = 'Adoption/HostedReferenceInCustomCode';

/**
 * The directory the workflow step scans: the one F46 acceptance 5's check runs over
 * (`check-no-hosted-stainless.mjs --sdk-output --root <N1>/.github`). Scoping to it keeps
 * `CHANGELOG.md` history, which may name the hosted service in past entries, out of the scan.
 */
export const scannedWorkflowDirectory = '.github';

/**
 * What a path segment naming a hosted Stainless identifier is printed as, so a workflow file or
 * directory whose own name holds one never carries it into the output (P8).
 */
export const redactedPathSegment = '<hosted name>';

/** The fix every `Adoption/HostedReferenceInCustomCode` carries (M7 design §3.3, step 8). */
export const hostedReferenceFix =
  'Remove the hosted reference in a commit of your own on the integrated branch, then adopt again: adoption never rewrites custom code.';
