/**
 * The bound on following links while judging a local `$ref` (D51).
 *
 * @remarks
 * `maxHops` (40) matches the Linux kernel's limit on links in one lookup; a loop of links past it
 * is refused rather than followed.
 */
export const referenceLinkLimits = { maxHops: 40 } as const;
