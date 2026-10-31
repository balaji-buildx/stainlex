import type { DefaultSections } from '../interfaces/i-default-sections.js';

/**
 * The value an absent `environments`, `resources` or `readme` takes.
 *
 * @remarks
 * The Stainless schema requires all three, but its own reference documents no default for any of
 * them, so these empty values are UNCONFIRMED (D38): an empty map of environments, an empty map of
 * resources, and a readme with no examples. Each use raises `Config/DefaultApplied`, so the user
 * learns that a default was assumed. Order is the order the notes are raised in.
 */
export const defaultSections: DefaultSections = {
  environments: {},
  resources: {},
  readme: {},
};
