import { describe, expect, it } from 'vitest';

import { denoPins } from './deno-pins.constant.js';

describe('denoPins', () => {
  it('carries an integrity for every package in the lock', () => {
    const packages = Object.entries(denoPins.lock.npm);

    expect(packages).toHaveLength(11);
    for (const [name, entry] of packages) {
      expect(entry.integrity, name).toMatch(/^sha512-[A-Za-z0-9+/]{86}==$/u);
    }
  });

  it('locks every pinned library at its pinned integrity', () => {
    for (const library of denoPins.libraries) {
      const name = library.specifier.slice('npm:'.length);

      expect(denoPins.lock.specifiers[library.specifier], library.specifier).toBe(
        name.slice(name.lastIndexOf('@') + 1),
      );
      expect(denoPins.lock.npm[name]?.integrity, library.specifier).toBe(library.integrity);
    }
  });
});
