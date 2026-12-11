/**
 * A Runscope test, bucket or resource name as a file and check name.
 *
 * @param name - the name as written.
 * @returns it lower case, every run of other characters as one `-`, none at either end; `''` when nothing is left.
 */
export function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '');
}

/**
 * Turns names into distinct check names, in order (final review B-I3): each is slugged, an empty slug falls back to
 * `<fallback>-<n>` (its 1-based place), and a slug already taken gets `-2`, then `-3`, so no two files collide.
 *
 * @param names - the names, in the order they are written.
 * @param fallback - the word an empty slug falls back to, such as `test` or `resource`.
 * @returns one distinct name per input, in the same order; the same input always gives the same names.
 */
export function toUniqueSlugs(names: readonly string[], fallback: string): string[] {
  const taken = new Set<string>();
  return names.map((name, index) => {
    const slug = toSlug(name);
    const base = slug === '' ? `${fallback}-${index + 1}` : slug;
    let unique = base;
    for (let suffix = 2; taken.has(unique); suffix += 1) {
      unique = `${base}-${suffix}`;
    }
    taken.add(unique);
    return unique;
  });
}
