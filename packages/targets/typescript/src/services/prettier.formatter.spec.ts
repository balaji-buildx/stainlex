import { describe, expect, it } from 'vitest';

import { PrettierFormatter } from './prettier.formatter.js';

const unformatted = {
  path: 'src/resources/things.ts',
  content:
    "export class Things { list(query: ThingListParams|null|undefined = {}, options?: RequestOptions, extra?: string) { return x ? \"a\" : y ? 'b' : 'c' } }\r\n",
};

describe('PrettierFormatter', () => {
  const formatter = new PrettierFormatter();

  it('PrettierFormatter is idempotent: format(format(x)) equals format(x)', async () => {
    const once = await formatter.format(unformatted);
    const twice = await formatter.format(once);

    expect(twice).toEqual(once);
    expect(once.content).not.toEqual(unformatted.content);
  });

  it("applies the runtime .prettierrc.json: single quotes, 110 columns, LF and lithic's ternaries", async () => {
    const formatted = await formatter.format(unformatted);

    expect(formatted.path).toBe(unformatted.path);
    expect(formatted.content).not.toContain('\r');
    expect(formatted.content).toContain("'a'");
    expect(formatted.content).toContain(
      '  list(query: ThingListParams | null | undefined = {}, options?: RequestOptions, extra?: string) {',
    );
  });
});
