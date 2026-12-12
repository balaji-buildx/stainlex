import { ToolchainKind, UnresolvableToolchainException } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { EnvToolchain } from './env.toolchain.js';

describe('EnvToolchain', () => {
  it('resolves Deno to the path it was given', () => {
    expect(new EnvToolchain('/opt/bin/deno').resolve(ToolchainKind.deno)).toBe('/opt/bin/deno');
  });

  it('refuses a toolchain the Lambda runner has none of', () => {
    expect(() => new EnvToolchain('/opt/bin/deno').resolve(ToolchainKind.python)).toThrow(
      UnresolvableToolchainException,
    );
  });
});
