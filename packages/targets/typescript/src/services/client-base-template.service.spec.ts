import { ArrayFormat, NestedFormat } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { ClientBaseSlotFault } from '../enums/client-base-slot-fault.enum.js';
import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import { QueryFormatSlot } from '../enums/query-format-slot.enum.js';
import { RequestOptionsSlot } from '../enums/request-options-slot.enum.js';
import { ClientBaseSlotException } from '../exceptions/client-base-slot.exception.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import { ClientBaseTemplateService } from './client-base-template.service.js';
import { RuntimeFilesService } from './runtime-files.service.js';

/** The client base template's slot set. */
const clientBaseSlots = Object.values(ClientBaseSlot);

/** The slots the spec's template marks as values; every other slot is a block. */
const valueSlots: ReadonlySet<ClientBaseSlot> = new Set([
  ClientBaseSlot.defaultTimeout,
  ClientBaseSlot.defaultMaxRetries,
  ClientBaseSlot.initialRetryDelay,
  ClientBaseSlot.maxRetryDelay,
  ClientBaseSlot.logEnvName,
]);

/** Writes one slot's site as the template marks it: an indented block, or a value in a const. */
function renderSite(slot: ClientBaseSlot): string {
  if (valueSlots.has(slot)) {
    return `const ${slot} = /* @stainlex-slot ${slot} */ 1;\n`;
  }
  return `  // @stainlex-slot ${slot}\n  standIn('${slot}');\n  // @stainlex-slot-end\n`;
}

/**
 * Builds a template with one site per slot, in enum order, after a header line. A slot in
 * `siteOverrides` is written as the override instead, so a test can drop, double or break one site.
 */
function buildTemplate(siteOverrides: ReadonlyMap<ClientBaseSlot, string> = new Map()): string {
  const sites = Object.values(ClientBaseSlot).map(
    (slot) => siteOverrides.get(slot) ?? renderSite(slot),
  );
  return `// header\n${sites.join('')}// footer\n`;
}

/** Builds one fill per slot, in enum order: a call for a block, the number 2 for a value. */
function buildFills(): IClientBaseSlotFill[] {
  return Object.values(ClientBaseSlot).map((slot) => ({
    slot,
    code: valueSlots.has(slot) ? '2' : `  filled('${slot}');`,
  }));
}

/** Replaces one slot's code in a full set of fills. */
function replaceFill(slot: ClientBaseSlot, code: string): IClientBaseSlotFill[] {
  return buildFills().map((fill) => (fill.slot === slot ? { slot, code } : fill));
}

/**
 * Runs `fillTemplate` and returns the exception it throws, failing the test when it throws none.
 * The slot set is the client base template's unless a test gives its own.
 */
function captureSlotException<TSlot extends string>(
  template: string,
  fills: ReadonlyArray<IClientBaseSlotFill<TSlot>>,
  slots: readonly string[] = clientBaseSlots,
): ClientBaseSlotException {
  try {
    new ClientBaseTemplateService([], new RuntimeFilesService()).fillTemplate(
      template,
      slots,
      fills,
    );
  } catch (error) {
    if (error instanceof ClientBaseSlotException) {
      return error;
    }
    throw error;
  }
  throw new Error('fillTemplate threw no ClientBaseSlotException');
}

const service = new ClientBaseTemplateService([], new RuntimeFilesService());

describe('ClientBaseTemplateService.fillTemplate', () => {
  it('a block stand-in is replaced and its markers removed', () => {
    const template = buildTemplate(
      new Map([
        [
          ClientBaseSlot.statics,
          'class A {\n  // @stainlex-slot statics\n  static X = 1;\n  // @stainlex-slot-end\n}\n',
        ],
      ]),
    );
    const output = service.fillTemplate(
      template,
      clientBaseSlots,
      replaceFill(ClientBaseSlot.statics, '  static Acme = this;'),
    );
    expect(output).toContain('class A {\n  static Acme = this;\n}\n');
    expect(output).not.toContain('@stainlex-slot');
    expect(output).not.toContain('standIn(');
    expect(output.startsWith('// header\n  filled(')).toBe(true);
    expect(output.endsWith('// footer\n')).toBe(true);
  });

  it('/* @stainlex-slot defaultTimeout */ 60000 becomes 600000', () => {
    const template = buildTemplate(
      new Map([
        [
          ClientBaseSlot.defaultTimeout,
          '  static DEFAULT_TIMEOUT = /* @stainlex-slot defaultTimeout */ 60000; // ten minutes\n',
        ],
      ]),
    );
    const output = service.fillTemplate(
      template,
      clientBaseSlots,
      replaceFill(ClientBaseSlot.defaultTimeout, '600000'),
    );
    expect(output).toContain('\n  static DEFAULT_TIMEOUT = 600000; // ten minutes\n');
  });

  it.each(["'acme'", 'true', 'false', 'null', 'undefined', '0.5', '60_000'])(
    'a value stand-in %s is one token and is replaced',
    (standIn) => {
      const template = buildTemplate(
        new Map([
          [
            ClientBaseSlot.maxRetryDelay,
            `const x = /* @stainlex-slot maxRetryDelay */ ${standIn};\n`,
          ],
        ]),
      );
      const output = service.fillTemplate(
        template,
        clientBaseSlots,
        replaceFill(ClientBaseSlot.maxRetryDelay, '8'),
      );
      expect(output).toContain('\nconst x = 8;\n');
    },
  );

  it('an empty fill leaves no blank line', () => {
    const template = buildTemplate(
      new Map([
        [
          ClientBaseSlot.statics,
          'class A {\n  // @stainlex-slot statics\n  static X = 1;\n  // @stainlex-slot-end\n}\n',
        ],
      ]),
    );
    const output = service.fillTemplate(
      template,
      clientBaseSlots,
      replaceFill(ClientBaseSlot.statics, ''),
    );
    expect(output).toContain('class A {\n}\n');
  });

  it('a null fill keeps the stand-in and removes the markers, for a block and for a value', () => {
    const template = buildTemplate(
      new Map([
        [
          ClientBaseSlot.statics,
          '  // @stainlex-slot statics\n  static X = 1;\n  // @stainlex-slot-end\n',
        ],
        [ClientBaseSlot.defaultTimeout, 'const t = /* @stainlex-slot defaultTimeout */ 60000;\n'],
      ]),
    );
    const fills = buildFills().map((fill) =>
      fill.slot === ClientBaseSlot.statics || fill.slot === ClientBaseSlot.defaultTimeout
        ? { slot: fill.slot, code: null }
        : fill,
    );

    const output = service.fillTemplate(template, clientBaseSlots, fills);

    expect(output).toContain('  static X = 1;\n');
    expect(output).toContain('const t = 60000;\n');
    expect(output).not.toContain('@stainlex-slot statics');
  });

  it('missing: a slot with no marker names the slot', () => {
    const template = buildTemplate(new Map([[ClientBaseSlot.authMembers, '']]));
    const exception = captureSlotException(template, buildFills());
    expect(exception).toMatchObject({ slot: 'authMembers', fault: ClientBaseSlotFault.missing });
    expect(exception.name).toBe('ClientBaseSlotException');
    expect(exception.message).toContain("'authMembers'");
  });

  it('duplicate: a slot marked twice names the slot', () => {
    const site = renderSite(ClientBaseSlot.statics);
    const template = buildTemplate(new Map([[ClientBaseSlot.statics, `${site}${site}`]]));
    expect(captureSlotException(template, buildFills())).toMatchObject({
      slot: 'statics',
      fault: ClientBaseSlotFault.duplicate,
    });
  });

  it('unknown: a marker that names no slot names the marker', () => {
    const template = `${buildTemplate()}// @stainlex-slot notASlot\n// @stainlex-slot-end\n`;
    expect(captureSlotException(template, buildFills())).toMatchObject({
      slot: 'notASlot',
      fault: ClientBaseSlotFault.unknown,
    });
  });

  it('unfilled: a slot with no fill names the slot', () => {
    const fills = buildFills().filter(({ slot }) => slot !== ClientBaseSlot.baseUrl);
    expect(captureSlotException(buildTemplate(), fills)).toMatchObject({
      slot: 'baseUrl',
      fault: ClientBaseSlotFault.unfilled,
    });
  });

  it('filledTwice: two fills for one slot name the slot', () => {
    const fills = [...buildFills(), { slot: ClientBaseSlot.clientImports, code: '' }];
    expect(captureSlotException(buildTemplate(), fills)).toMatchObject({
      slot: 'clientImports',
      fault: ClientBaseSlotFault.filledTwice,
    });
  });

  it('leftover: an unclosed block names the slot', () => {
    const template = buildTemplate(
      new Map([[ClientBaseSlot.statics, '  // @stainlex-slot statics\n  static X = 1;\n']]),
    );
    expect(captureSlotException(template, buildFills())).toMatchObject({
      slot: 'statics',
      fault: ClientBaseSlotFault.leftover,
    });
  });

  it('leftover: a block opened inside another names the open slot', () => {
    const template = buildTemplate(
      new Map([
        [
          ClientBaseSlot.statics,
          '  // @stainlex-slot statics\n  // @stainlex-slot authMembers\n  // @stainlex-slot-end\n',
        ],
      ]),
    );
    expect(captureSlotException(template, buildFills())).toMatchObject({
      slot: 'statics',
      fault: ClientBaseSlotFault.leftover,
    });
  });

  it('leftover: an end marker with no open block names the end marker', () => {
    const template = `${buildTemplate()}  // @stainlex-slot-end\n`;
    expect(captureSlotException(template, buildFills())).toMatchObject({
      slot: '@stainlex-slot-end',
      fault: ClientBaseSlotFault.leftover,
    });
  });

  it.each(['someIdentifier', "'it\\'s'", '-1', ''])(
    'leftover: a value marker followed by %j names the slot',
    (standIn) => {
      const template = buildTemplate(
        new Map([
          [
            ClientBaseSlot.maxRetryDelay,
            `const x = /* @stainlex-slot maxRetryDelay */ ${standIn};\n`,
          ],
        ]),
      );
      expect(captureSlotException(template, buildFills())).toMatchObject({
        slot: 'maxRetryDelay',
        fault: ClientBaseSlotFault.leftover,
      });
    },
  );

  it('a fill containing @stainlex-slot is written verbatim', () => {
    const code =
      '  /** Reads `// @stainlex-slot statics` and /* @stainlex-slot x */ literally. */\n  // @stainlex-slot-end';
    const output = service.fillTemplate(
      buildTemplate(),
      clientBaseSlots,
      replaceFill(ClientBaseSlot.authMembers, code),
    );
    expect(output).toContain(`\n${code}\n`);
  });

  it('a fill containing $& and $$ is written verbatim', () => {
    const code = "  const price = '$$' + '$&' + \"$'\";";
    const output = service.fillTemplate(
      buildTemplate(),
      clientBaseSlots,
      replaceFill(ClientBaseSlot.optionFields, code),
    );
    expect(output).toContain(`\n${code}\n`);
  });

  it('two runs give identical bytes', () => {
    const fills = buildFills();
    const first = service.fillTemplate(buildTemplate(), clientBaseSlots, fills);
    const second = new ClientBaseTemplateService([], new RuntimeFilesService()).fillTemplate(
      buildTemplate(),
      clientBaseSlots,
      [...fills].reverse(),
    );
    expect(second).toBe(first);
  });

  it('leftover: a value marker inside a block stand-in names the block', () => {
    const template = buildTemplate(
      new Map([
        [
          ClientBaseSlot.statics,
          '  // @stainlex-slot statics\n  static X = /* @stainlex-slot statics */ 1;\n  // @stainlex-slot-end\n',
        ],
      ]),
    );
    expect(captureSlotException(template, buildFills())).toMatchObject({
      slot: 'statics',
      fault: ClientBaseSlotFault.leftover,
    });
  });

  it('leftover: a stray marker in a template comment outside any slot', () => {
    const template = `${buildTemplate()}/** Mentions @stainlex-slot in prose. */\n`;
    expect(captureSlotException(template, buildFills())).toMatchObject({
      slot: 'in',
      fault: ClientBaseSlotFault.leftover,
    });
  });

  it('leftover: a CRLF template never fills silently', () => {
    const template = buildTemplate().replaceAll('\n', '\r\n');
    expect(captureSlotException(template, buildFills())).toMatchObject({
      fault: ClientBaseSlotFault.leftover,
    });
  });

  it('a value slot as the last bytes of the template, with no newline, is filled', () => {
    const template = `${buildTemplate(new Map([[ClientBaseSlot.maxRetryDelay, '']]))}x = /* @stainlex-slot maxRetryDelay */ 1`;
    const output = service.fillTemplate(
      template,
      clientBaseSlots,
      replaceFill(ClientBaseSlot.maxRetryDelay, '8'),
    );
    expect(output.endsWith('// footer\nx = 8')).toBe(true);
  });

  it('a block whose end marker is the last line, with no newline, keeps no line end', () => {
    const template = `${buildTemplate(new Map([[ClientBaseSlot.statics, '']]))}  // @stainlex-slot statics\n  static X = 1;\n  // @stainlex-slot-end`;
    const output = service.fillTemplate(
      template,
      clientBaseSlots,
      replaceFill(ClientBaseSlot.statics, '  static Acme = this;'),
    );
    expect(output.endsWith('// footer\n  static Acme = this;')).toBe(true);
  });

  it('a second template fills from its own slot set, and is checked against it alone', () => {
    const querySlots = ['arrayFormat', 'nestedFormat'];
    const template =
      "const arrays = /* @stainlex-slot arrayFormat */ 'comma';\n" +
      "const nested = /* @stainlex-slot nestedFormat */ 'brackets';\n";
    const output = service.fillTemplate(template, querySlots, [
      { slot: 'nestedFormat', code: "'dots'" },
      { slot: 'arrayFormat', code: "'repeat'" },
    ]);
    expect(output).toBe("const arrays = 'repeat';\nconst nested = 'dots';\n");
    const blockTemplate = `${template}// @stainlex-slot statics\n// @stainlex-slot-end\n`;
    expect(captureSlotException(blockTemplate, [], querySlots)).toMatchObject({
      slot: 'statics',
      fault: ClientBaseSlotFault.unknown,
    });
    expect(captureSlotException(template, [], [...querySlots, 'indexFormat'])).toMatchObject({
      slot: 'indexFormat',
      fault: ClientBaseSlotFault.missing,
    });
  });
});

describe('the client base template, runtime/src/client-base.ts', () => {
  it('every ClientBaseSlot has one marker in client-base.ts', async () => {
    const template = await new RuntimeFilesService().readClientBaseTemplate();
    const emptyFills = clientBaseSlots.map((slot) => ({ slot, code: '' }));

    for (const slot of clientBaseSlots) {
      expect(template.match(new RegExp(`@stainlex-slot ${slot}\\b`, 'g')), slot).toHaveLength(1);
    }
    expect(() =>
      new ClientBaseTemplateService([], new RuntimeFilesService()).fillTemplate(
        template,
        clientBaseSlots,
        emptyFills,
      ),
    ).not.toThrow();
  });
});

describe('the query template, runtime/src/internal/utils/query.ts (task 48, ruling 21-a)', () => {
  /** The query template's own slot set. */
  const querySlots = Object.values(QueryFormatSlot);

  /** The runtime file the query template ships as. */
  const queryTemplatePath = 'src/internal/utils/query.ts';

  /** Reads the query template as it ships, before its slots are filled. */
  async function readQueryTemplate(): Promise<IOutputFile> {
    const files = await new RuntimeFilesService().readRuntimeFiles('Acme', false, []);
    const template = files.find(({ path }) => path === queryTemplatePath);
    if (template === undefined) {
      throw new Error(`${queryTemplatePath} is not a runtime file`);
    }
    return template;
  }

  it('the slot table and the template markers match one for one', async () => {
    const { content } = await readQueryTemplate();

    for (const slot of querySlots) {
      expect(content.match(new RegExp(`@stainlex-slot ${slot}\\b`, 'g')), slot).toHaveLength(1);
    }
    expect(content.match(/@stainlex-slot /g)).toHaveLength(querySlots.length);
  });

  it("the query-format slots hold 'repeat' and 'dots' for that config, and no other file changes", async () => {
    const template = await readQueryTemplate();
    const other = { path: 'src/internal/utils/sleep.ts', content: '/* @stainlex-slot x */ 1' };

    const [query, untouched] = service.fillQueryFormat(
      { arrayFormat: ArrayFormat.repeat, nestedFormat: NestedFormat.dots, targetDefaults: [] },
      [template, other],
    );

    expect(query?.content).toContain("  arrayFormat: 'repeat',\n  nestedFormat: 'dots',\n");
    expect(query?.content).not.toContain('@stainlex-slot');
    expect(untouched).toBe(other);
  });

  it('a default config fills exactly the stand-ins, so only the markers leave the file', async () => {
    const template = await readQueryTemplate();

    const [query] = service.fillQueryFormat(
      { arrayFormat: ArrayFormat.comma, nestedFormat: NestedFormat.brackets, targetDefaults: [] },
      [template],
    );

    expect(query?.content).toBe(template.content.replaceAll(/\/\* @stainlex-slot \w+ \*\/ /g, ''));
  });
  it('a missing query template is a missing slot, never a silently unsent format', () => {
    let fault: unknown;
    try {
      service.fillQueryFormat(
        { arrayFormat: ArrayFormat.repeat, nestedFormat: NestedFormat.dots, targetDefaults: [] },
        [{ path: 'src/internal/utils/sleep.ts', content: '' }],
      );
    } catch (error) {
      fault = error;
    }

    expect(fault).toBeInstanceOf(ClientBaseSlotException);
    expect(fault).toMatchObject({
      slot: QueryFormatSlot.queryArrayFormat,
      fault: ClientBaseSlotFault.missing,
    });
  });
});

describe('the request options template, runtime/src/internal/request-options.ts (M5c task 495)', () => {
  /** The runtime file the request options template ships as. */
  const requestOptionsPath = 'src/internal/request-options.ts';

  /** Reads the template as it ships, before its slots are filled. */
  async function readRequestOptionsTemplate(): Promise<IOutputFile> {
    const files = await new RuntimeFilesService().readRuntimeFiles('Acme', false, []);
    const template = files.find(({ path }) => path === requestOptionsPath);
    if (template === undefined) {
      throw new Error(`${requestOptionsPath} is not a runtime file`);
    }
    return template;
  }

  it('an SDK that sends __security keeps the option and its type, and loses only the markers', async () => {
    const template = await readRequestOptionsTemplate();

    const [filled] = service.fillRequestOptions(true, [template]);

    expect(filled?.content).toContain('export type SecurityRequirement');
    expect(filled?.content).toContain('__security?: SecurityRequirement');
    expect(filled?.content).not.toContain('@stainlex-slot');
  });

  it('an SDK that never sends __security has neither the option nor its type nor a marker', async () => {
    const template = await readRequestOptionsTemplate();

    const [filled] = service.fillRequestOptions(false, [template]);

    expect(filled?.content).not.toContain('SecurityRequirement');
    expect(filled?.content).not.toContain('__security');
    expect(filled?.content).toContain('defaultBaseURL?: string | undefined;');
    expect(filled?.content).not.toContain('@stainlex-slot');
  });

  it('a missing request options template is a missing slot', () => {
    let fault: unknown;
    try {
      service.fillRequestOptions(true, []);
    } catch (error) {
      fault = error;
    }

    expect(fault).toBeInstanceOf(ClientBaseSlotException);
    expect(fault).toMatchObject({
      slot: RequestOptionsSlot.securityRequirementType,
      fault: ClientBaseSlotFault.missing,
    });
  });
});
