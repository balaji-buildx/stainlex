import type { IQuerySettingsModel, ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { ClientBaseSlotFault } from '../enums/client-base-slot-fault.enum.js';
import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import { ParseSlot } from '../enums/parse-slot.enum.js';
import { QueryFormatSlot } from '../enums/query-format-slot.enum.js';
import { RequestOptionsSlot } from '../enums/request-options-slot.enum.js';
import { ResourceSlot } from '../enums/resource-slot.enum.js';
import { ClientBaseSlotException } from '../exceptions/client-base-slot.exception.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotSite } from '../interfaces/i-client-base-slot-site.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { RuntimeFilesService } from './runtime-files.service.js';

/** The text every slot marker holds. */
const slotMarkerText = '@stainlex-slot';

/**
 * A block slot: its start-marker line `// @stainlex-slot <name>`, everything up to the first
 * end-marker line `// @stainlex-slot-end`, and that line's newline. The name must follow a space,
 * so the end marker is never read as a start.
 */
const blockSitePattern =
  /^[ \t]*\/\/ @stainlex-slot (\S+)[ \t]*\n([\s\S]*?)^[ \t]*\/\/ @stainlex-slot-end[ \t]*(\n|$)/gm;

/**
 * A value slot: `/* @stainlex-slot <name> *\/`, one space and its stand-in token, which is a number,
 * a single-quoted string without escapes, `true`, `false`, `null` or `undefined`. The token is
 * optional in the pattern, so a marker with no token is found and reported as leftover.
 */
const valueSitePattern =
  /\/\* @stainlex-slot (\S+) \*\/(?: (\d[\d_]*(?:\.\d+)?|'[^'\\\n]*'|true|false|null|undefined)(?![\w$.']))?/g;

/** The runtime file the query template ships as, whose `queryFormat` holds the query-format slots. */
const queryTemplatePath = 'src/internal/utils/query.ts';

/** The runtime file the request options template ships as, whose `__security` is its two slots. */
const requestOptionsTemplatePath = 'src/internal/request-options.ts';

/** The runtime file the resource template ships as, whose `_key` is its one slot. */
const resourceTemplatePath = 'src/core/resource.ts';

/** The response-parsing template, `runtime/src/internal/parse.ts`, as the runtime files name it. */
const parseTemplatePath = 'src/internal/parse.ts';

/** `WithRequestID`'s exclusion line in an SDK with no pagination, which has no page type. */
const unpagedExclusion = '    T extends readonly unknown[] | Response ?';

/** A marker the block and value patterns did not read, and the name it gives if it gives one. */
const leftoverMarkerPattern = /@stainlex-slot(?:-end)?(?: (\S+))?/;

/**
 * Fills the named slots of a runtime code template with code from the SDK model (D71): the client
 * base template, `runtime/src/client-base.ts`, with `ClientBaseSlot`, and any other template with
 * its own slot set (ruling 21-a; the query template's format values, task 48).
 *
 * @remarks
 * The markers are read from the template once, before any fill is inserted, and the output is
 * assembled from the template's own text between the sites and the fills. A fill is therefore never
 * read as a marker: a user's description containing `@stainlex-slot` is written verbatim (N10,
 * Review Focus 1). Every mismatch between the slots, the markers and the fills is a
 * `ClientBaseSlotException`.
 */
export class ClientBaseTemplateService {
  /**
   * @param slotWriters - the writers that fill the client base template's slots from the SDK model;
   * no two fill one slot.
   * @param runtimeFilesService - renames the template's placeholders, as it does every runtime file's.
   */
  constructor(
    private readonly slotWriters: readonly IClientBaseSlotWriter[],
    private readonly runtimeFilesService: RuntimeFilesService,
  ) {}

  /**
   * Builds the client base of one SDK: the template with its placeholders renamed for the SDK's
   * client class, then every `ClientBaseSlot` filled by the slot writers.
   *
   * @param model - the SDK model the writer writes.
   * @param template - the client base template's text, `runtime/src/client-base.ts`.
   * @returns the top of the generated `src/client.ts`, up to and including `Base<Client>`.
   * @remarks
   * The placeholders are renamed before the slots are filled, so a user's text in a fill, such as a
   * description that mentions `StainlexClient`, is written as it is.
   * @throws {ClientBaseSlotException} when the template's markers and the writers' fills do not
   * match one for one.
   */
  buildClientBase(model: ISdkModel, template: string): string {
    return this.fillTemplate(
      this.runtimeFilesService.renamePlaceholders(
        template,
        model.client.className,
        model.client.isTreeShakable,
      ),
      Object.values(ClientBaseSlot),
      this.slotWriters.flatMap((slotWriter) => slotWriter.listSlotFills(model)),
    );
  }

  /**
   * Fills the query template's slots, `QueryFormatSlot`, with the SDK's query formats, so its client
   * sends the configured `query_settings` (F19 contracts 1 and 2; task 48, ruling 21-a). Unconfirmed
   * name.
   *
   * @param querySettings - the query formats the SDK sends.
   * @param runtimeFiles - the runtime files, renamed for the SDK.
   * @returns the runtime files, the query template among them filled and the rest as given. A
   *   default config fills exactly the template's stand-ins, `'comma'` and `'brackets'`.
   * @throws {ClientBaseSlotException} when the query template is not among the runtime files
   *   (`missing`, naming `queryArrayFormat`), or its markers and its slot set differ.
   */
  fillQueryFormat(
    querySettings: IQuerySettingsModel,
    runtimeFiles: readonly IOutputFile[],
  ): IOutputFile[] {
    const fills: ReadonlyArray<IClientBaseSlotFill<QueryFormatSlot>> = [
      { slot: QueryFormatSlot.queryArrayFormat, code: `'${querySettings.arrayFormat}'` },
      { slot: QueryFormatSlot.queryNestedFormat, code: `'${querySettings.nestedFormat}'` },
    ];
    if (!runtimeFiles.some(({ path }) => path === queryTemplatePath)) {
      throw new ClientBaseSlotException(
        QueryFormatSlot.queryArrayFormat,
        ClientBaseSlotFault.missing,
      );
    }
    return runtimeFiles.map((file) =>
      file.path === queryTemplatePath
        ? {
            ...file,
            content: this.fillTemplate(file.content, Object.values(QueryFormatSlot), fills),
          }
        : file,
    );
  }

  /**
   * Fills the request options template's slots: `SecurityRequirement` and `RequestOptions#__security`
   * stay in an SDK that sends the option and are removed from one that never does, so its
   * `RequestOptions` is the reference SDK's (F21 note; M5c task 495).
   *
   * @param isSecurityOptionSent - whether anything in the SDK sends `__security`: per-endpoint
   *   security, an OAuth2 client-credentials scheme, or a WebSocket.
   * @param runtimeFiles - the runtime files, renamed for the SDK.
   * @returns the runtime files, the request options template among them filled and the rest as
   *   given.
   * @throws {ClientBaseSlotException} when the request options template is not among the runtime
   *   files (`missing`, naming `securityRequirementType`), or its markers and its slot set differ.
   */
  fillRequestOptions(
    isSecurityOptionSent: boolean,
    runtimeFiles: readonly IOutputFile[],
  ): IOutputFile[] {
    const fills = Object.values(RequestOptionsSlot).map((slot) => ({
      slot,
      code: isSecurityOptionSent ? null : '',
    }));
    if (!runtimeFiles.some(({ path }) => path === requestOptionsTemplatePath)) {
      throw new ClientBaseSlotException(
        RequestOptionsSlot.securityRequirementType,
        ClientBaseSlotFault.missing,
      );
    }
    return runtimeFiles.map((file) =>
      file.path === requestOptionsTemplatePath
        ? {
            ...file,
            content: this.fillTemplate(file.content, Object.values(RequestOptionsSlot), fills),
          }
        : file,
    );
  }

  /**
   * Fills the resource template, `core/resource.ts`: `APIResource` keeps its `_key` when the SDK has
   * `enable_treeshaking` on, and with it off the block is removed, so the file is what it was before
   * the option (F21, M5c task 507).
   *
   * @param isTreeShakable - whether `enable_treeshaking` is on.
   * @param runtimeFiles - the runtime files, renamed for the SDK.
   * @returns the runtime files, the resource template among them filled.
   * @throws {ClientBaseSlotException} when the resource template is not among the runtime files
   *   (`missing`, naming `resourceKey`), or its markers and its slot set differ.
   */
  fillResourceTemplate(
    isTreeShakable: boolean,
    runtimeFiles: readonly IOutputFile[],
  ): IOutputFile[] {
    if (!runtimeFiles.some(({ path }) => path === resourceTemplatePath)) {
      throw new ClientBaseSlotException(ResourceSlot.resourceKey, ClientBaseSlotFault.missing);
    }
    const fills = [{ slot: ResourceSlot.resourceKey, code: isTreeShakable ? null : '' }];
    return runtimeFiles.map((file) =>
      file.path === resourceTemplatePath
        ? { ...file, content: this.fillTemplate(file.content, Object.values(ResourceSlot), fills) }
        : file,
    );
  }

  /**
   * Fills the response-parsing template, `internal/parse.ts`: in an SDK with a pagination scheme it is
   * written as the template has it, and in one with none it neither imports `AbstractPage` nor names
   * it in `WithRequestID`, because `core/pagination.ts` does not ship there (H-M7 11).
   *
   * @param isPaged - whether the SDK has a pagination scheme.
   * @param runtimeFiles - the runtime files, renamed for the SDK.
   * @returns the runtime files, the parsing template among them filled.
   * @throws {ClientBaseSlotException} when the parsing template is not among the runtime files
   *   (`missing`, naming `pageImport`), or its markers and its slot set differ.
   */
  fillParseTemplate(isPaged: boolean, runtimeFiles: readonly IOutputFile[]): IOutputFile[] {
    if (!runtimeFiles.some(({ path }) => path === parseTemplatePath)) {
      throw new ClientBaseSlotException(ParseSlot.pageImport, ClientBaseSlotFault.missing);
    }
    const fills = [
      { slot: ParseSlot.pageImport, code: isPaged ? null : '' },
      { slot: ParseSlot.pageExclusion, code: isPaged ? null : unpagedExclusion },
    ];
    return runtimeFiles.map((file) =>
      file.path === parseTemplatePath
        ? { ...file, content: this.fillTemplate(file.content, Object.values(ParseSlot), fills) }
        : file,
    );
  }

  /**
   * Fills every slot of the template. A block fill replaces the marker lines and everything between
   * them, and an empty one leaves no line. A value fill replaces the marker and its stand-in token.
   *
   * @param template - the template's text.
   * @param slots - the template's own slot set, for example `Object.values(ClientBaseSlot)`: each
   * must be marked exactly once, and no other name may be.
   * @param fills - one fill per slot of `slots`, in any order.
   * @returns the template with every slot filled and no marker of its own left.
   * @throws {ClientBaseSlotException} when a marker is leftover or unknown, a slot is missing,
   * duplicated, unfilled or filled twice.
   */
  fillTemplate<TSlot extends string>(
    template: string,
    slots: readonly TSlot[],
    fills: ReadonlyArray<IClientBaseSlotFill<TSlot>>,
  ): string {
    const sites = this.scanSites(template);
    this.assertSitesMatchSlots(sites, slots);
    const codes = this.requireFillCodes(fills);
    let output = '';
    let cursor = 0;
    for (const site of sites) {
      const code = codes.get(site.slotName);
      if (code === undefined) {
        throw new ClientBaseSlotException(site.slotName, ClientBaseSlotFault.unfilled);
      }
      output += template.slice(cursor, site.start);
      output += this.renderFill(code, site);
      cursor = site.end;
    }
    return output + template.slice(cursor);
  }

  /**
   * Writes what stands in the place of one site: nothing for an empty fill, the template's own
   * stand-in for a `null` one, else the fill with the site's terminator.
   *
   * @param code - the slot's fill code.
   * @param site - the site the code is written at.
   * @returns the text that replaces the site.
   */
  private renderFill(code: string | null, site: IClientBaseSlotSite): string {
    if (code === null) {
      return site.standIn;
    }
    return code === '' ? '' : `${code}${site.fillTerminator}`;
  }

  /**
   * Reads every slot site of the template, blocks first and then the values in the text between
   * them.
   *
   * @returns the sites in template order.
   * @throws {ClientBaseSlotException} `leftover` for a marker neither form reads.
   */
  private scanSites(template: string): IClientBaseSlotSite[] {
    const blockSites = this.scanBlockSites(template);
    const gapStarts = [0, ...blockSites.map(({ end }) => end)];
    const gapEnds = [...blockSites.map(({ start }) => start), template.length];
    const valueSites = gapStarts.flatMap((gapStart, index) =>
      this.scanValueSites(template, gapStart, gapEnds[index] ?? template.length),
    );
    return [...blockSites, ...valueSites].sort((first, second) => first.start - second.start);
  }

  /**
   * Reads the block sites of the template.
   *
   * @throws {ClientBaseSlotException} `leftover` naming a block whose stand-in holds a marker: a
   * block opened inside it, or a value slot in it.
   */
  private scanBlockSites(template: string): IClientBaseSlotSite[] {
    const sites: IClientBaseSlotSite[] = [];
    for (const site of template.matchAll(blockSitePattern)) {
      const [lines, slotName = '', standIn = '', newline = ''] = site;
      if (standIn.includes(slotMarkerText)) {
        throw new ClientBaseSlotException(slotName, ClientBaseSlotFault.leftover);
      }
      sites.push({
        slotName,
        start: site.index,
        end: site.index + lines.length,
        fillTerminator: newline,
        standIn,
      });
    }
    return sites;
  }

  /**
   * Reads the value sites in one stretch of the template between block sites.
   *
   * @param template - the template's text.
   * @param gapStart - the offset the stretch starts at.
   * @param gapEnd - the offset just past the stretch.
   * @throws {ClientBaseSlotException} `leftover` for a value marker with no stand-in token, an
   * unclosed block, an end marker with no open block, or any other marker neither form reads.
   */
  private scanValueSites(
    template: string,
    gapStart: number,
    gapEnd: number,
  ): IClientBaseSlotSite[] {
    const gap = template.slice(gapStart, gapEnd);
    const sites: IClientBaseSlotSite[] = [];
    for (const site of gap.matchAll(valueSitePattern)) {
      const [marker, slotName = '', standIn] = site;
      if (standIn === undefined) {
        throw new ClientBaseSlotException(slotName, ClientBaseSlotFault.leftover);
      }
      const start = gapStart + site.index;
      sites.push({ slotName, start, end: start + marker.length, fillTerminator: '', standIn });
    }
    const leftoverMarker = leftoverMarkerPattern.exec(gap.replaceAll(valueSitePattern, ''));
    if (leftoverMarker !== null) {
      const [marker, slotName = marker] = leftoverMarker;
      throw new ClientBaseSlotException(slotName, ClientBaseSlotFault.leftover);
    }
    return sites;
  }

  /**
   * Checks that every slot site names a slot of the template's set, no slot is marked twice, and
   * every slot is marked.
   *
   * @param sites - the template's slot sites.
   * @param slots - the template's own slot set.
   * @throws {ClientBaseSlotException} `unknown`, `duplicate` or `missing`, naming the slot.
   */
  private assertSitesMatchSlots(
    sites: readonly IClientBaseSlotSite[],
    slots: readonly string[],
  ): void {
    const slotNames = new Set(slots);
    const markedSlotNames = new Set<string>();
    for (const { slotName } of sites) {
      if (!slotNames.has(slotName)) {
        throw new ClientBaseSlotException(slotName, ClientBaseSlotFault.unknown);
      }
      if (markedSlotNames.has(slotName)) {
        throw new ClientBaseSlotException(slotName, ClientBaseSlotFault.duplicate);
      }
      markedSlotNames.add(slotName);
    }
    const missingSlot = slots.find((slot) => !markedSlotNames.has(slot));
    if (missingSlot !== undefined) {
      throw new ClientBaseSlotException(missingSlot, ClientBaseSlotFault.missing);
    }
  }

  /**
   * Indexes the fills by slot.
   *
   * @returns each slot's code, by slot name.
   * @throws {ClientBaseSlotException} `filledTwice` when two fills name one slot.
   */
  private requireFillCodes<TSlot extends string>(
    fills: ReadonlyArray<IClientBaseSlotFill<TSlot>>,
  ): ReadonlyMap<string, string | null> {
    const codes = new Map<string, string | null>();
    for (const { slot, code } of fills) {
      if (codes.has(slot)) {
        throw new ClientBaseSlotException(slot, ClientBaseSlotFault.filledTwice);
      }
      codes.set(slot, code);
    }
    return codes;
  }
}
