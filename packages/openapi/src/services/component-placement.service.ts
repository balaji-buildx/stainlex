import { basename, extname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { DiagnosticCollector, ISpecLocation } from '@stainlex/diagnostics';

import {
  componentMapKeys,
  componentsOnlySections,
  requestBodyKey,
  schemaContainerKeys,
  schemaValueKeys,
} from '../constants/component-section.constant.js';
import type { IConflictLocations } from '../interfaces/i-conflict-locations.js';
import type { IBundleRun } from '../interfaces/i-bundle-run.js';
import type { IPlacedComponent } from '../interfaces/i-placed-component.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { IReferenceTarget } from '../interfaces/i-reference-target.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Decides where a bundled reference's target goes under `#/components`, and merges every placed
 * component into the root (F1).
 *
 * @remarks
 * A target is placed at `#/components/<section>/<name>`, where `<name>` is the fragment's last
 * segment, else the file's base name without its extension. A name already holding deep-equal
 * content is reused; different content is `OAS/ConflictingComponent` naming both locations, and
 * the first definition is kept (P6: never one copy silently). The root's own components come
 * first, so a root component with the same name always wins.
 */
export class ComponentPlacementService {
  /**
   * @param specPointerService - writes JSON pointers and locates nodes.
   * @param specDiagnosticService - records the conflicts.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly specDiagnosticService: SpecDiagnosticService,
  ) {}

  /**
   * Finds the `components` section a `$ref` at a bundled position names.
   *
   * @param outputSegments - the `$ref` object's pointer in the bundled document, as segments.
   * @returns the section, or `null` when the position is none of the six kinds that are placed
   *   (a path item, a link, a callback), so the target is inlined instead.
   * @remarks
   * Decided from the bundled position, not the source one: `card.yaml`'s own `/properties/brand`
   * says nothing about what `Card` is, `/components/schemas/Card/properties/brand` does. Map
   * parents are checked before the schema keywords, so a property named `parameters` is still a
   * schema and a header named `schema` is still a header.
   */
  toComponentSection(outputSegments: readonly string[]): string | null {
    const key = outputSegments.at(-1) ?? '';
    const sectionFromParent = this.toSectionFromParent(
      outputSegments.at(-2) ?? '',
      outputSegments.at(-3),
    );
    if (sectionFromParent !== null) {
      return sectionFromParent;
    }
    if (schemaValueKeys.includes(key)) {
      return 'schemas';
    }
    return key === requestBodyKey ? 'requestBodies' : null;
  }

  /**
   * Whether a position is an entry of a `components` section itself, which a reference fills in
   * place rather than pointing at itself.
   *
   * @param outputSegments - the position in the bundled document, as segments.
   * @returns `true` for `/components/<section>/<name>`.
   */
  isSectionEntry(outputSegments: readonly string[]): boolean {
    return outputSegments.length === 3 && outputSegments[0] === 'components';
  }

  /**
   * Names a target, assigns it its internal `$ref` before its content is copied, and claims the
   * name if it is free, so components keep first-reference order.
   *
   * @param target - the node being placed.
   * @param section - its `components` section.
   * @param referenceLocation - the `$ref` that placed it.
   * @param run - the bundle's state.
   * @returns the component, whose `content` the caller fills and then passes to {@link settle}.
   */
  reserve(
    target: IReferenceTarget,
    section: string,
    referenceLocation: ISpecLocation | null,
    run: IBundleRun,
  ): IPlacedComponent {
    const lastSegment = target.segments.at(-1) ?? '';
    const name =
      lastSegment === '' ? basename(target.file.path, extname(target.file.path)) : lastSegment;
    const pointer = this.specPointerService.format(['components', section, name]);
    const sourcePointer = this.specPointerService.format(target.segments);
    const component: IPlacedComponent = {
      section,
      name,
      pointer,
      content: undefined,
      origins: [{ pointerPrefix: pointer, file: target.file.file, sourcePointer }],
      referenceLocation,
      sourceLocation: this.specPointerService.locateNearest(target.file.positions, sourcePointer),
    };
    run.assignedReferences.set(target.key, `#${pointer}`);
    if (!run.placedComponents.has(pointer)) {
      run.placedComponents.set(pointer, component);
    }
    return component;
  }

  /**
   * Checks a copied component against the one that claimed its name first, if another did.
   *
   * @param component - the component, its content filled.
   * @param run - the bundle's state; receives `OAS/ConflictingComponent` when the contents differ.
   */
  settle(component: IPlacedComponent, run: IBundleRun): void {
    const claimant = run.placedComponents.get(component.pointer);
    if (
      claimant !== undefined &&
      claimant !== component &&
      !isDeepStrictEqual(claimant.content, component.content)
    ) {
      this.reportConflict(component, claimant.sourceLocation, run.collector);
    }
  }

  /**
   * Adds every placed component to the root's `components`, after the root's own.
   *
   * @param data - the bundled root, already known to be a mapping.
   * @param origins - receives the origins of every component added.
   * @param run - the bundle's state; receives `OAS/ConflictingComponent` for a name the root
   *   already holds with different content.
   * @returns the root with its components merged.
   * @throws Error when `data` is not a mapping, which the version check rules out before bundling.
   */
  mergeIntoRoot(data: JsonValue, origins: IPointerOrigin[], run: IBundleRun): IJsonObject {
    if (!this.isJsonObject(data)) {
      throw new Error('the root spec reached the bundler without being a mapping');
    }
    const rootComponents = data.components ?? {};
    if (run.placedComponents.size === 0 || !this.isJsonObject(rootComponents)) {
      return data;
    }
    const sections = new Map(Object.entries(rootComponents));
    for (const [section, entries] of this.collectAdditions(rootComponents, origins, run)) {
      const rootSection = sections.get(section) ?? {};
      if (this.isJsonObject(rootSection)) {
        sections.set(section, { ...rootSection, ...Object.fromEntries(entries) });
      }
    }
    return { ...data, components: Object.fromEntries(sections) };
  }

  /**
   * Whether a value is a JSON object rather than an array, a scalar or nothing.
   *
   * @param value - the value.
   * @returns the narrowing.
   */
  isJsonObject(value: JsonValue | undefined): value is IJsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private toSectionFromParent(parent: string, grandparent: string | undefined): string | null {
    if (schemaContainerKeys.includes(parent)) {
      return 'schemas';
    }
    const isComponentsOnlyEntry =
      grandparent === 'components' && componentsOnlySections.includes(parent);
    return componentMapKeys.includes(parent) || isComponentsOnlyEntry ? parent : null;
  }

  /**
   * Groups the placed components the root does not already hold by section, in placement order,
   * and records their origins.
   */
  private collectAdditions(
    rootComponents: IJsonObject,
    origins: IPointerOrigin[],
    run: IBundleRun,
  ): Map<string, Map<string, JsonValue>> {
    const additions = new Map<string, Map<string, JsonValue>>();
    for (const component of run.placedComponents.values()) {
      if (this.isHeldByRoot(component, rootComponents, run)) {
        continue;
      }
      const entries = additions.get(component.section) ?? new Map<string, JsonValue>();
      additions.set(component.section, entries.set(component.name, component.content ?? null));
      origins.push(...component.origins);
    }
    return additions;
  }

  /**
   * Whether the root already defines a component's name, reporting a conflict when the root's
   * definition differs.
   */
  private isHeldByRoot(
    component: IPlacedComponent,
    rootComponents: IJsonObject,
    run: IBundleRun,
  ): boolean {
    const rootSection = rootComponents[component.section];
    const rootEntry = this.isJsonObject(rootSection) ? rootSection[component.name] : undefined;
    if (rootEntry === undefined) {
      return false;
    }
    if (!isDeepStrictEqual(rootEntry, component.content)) {
      const rootLocation = run.rootFile.positions.positionOf(component.pointer);
      this.reportConflict(component, rootLocation, run.collector);
    }
    return true;
  }

  /**
   * Records two definitions of one component with different content, naming both locations.
   *
   * @param pointer - the component's RFC 6901 pointer in the bundled document.
   * @param locations - both definitions, and where the finding points.
   * @param collector - receives `OAS/ConflictingComponent`.
   */
  reportConflictingDefinitions(
    pointer: string,
    locations: IConflictLocations,
    collector: DiagnosticCollector,
  ): void {
    this.specDiagnosticService.reportConflictingComponent(
      collector,
      locations.reported,
      `The component '#${pointer}' is defined at ${this.describeLocation(locations.first)} and differently at ${this.describeLocation(locations.second)}. The first definition is used.`,
    );
  }

  private reportConflict(
    component: IPlacedComponent,
    firstLocation: ISpecLocation | null,
    collector: DiagnosticCollector,
  ): void {
    this.reportConflictingDefinitions(
      component.pointer,
      {
        first: firstLocation,
        second: component.sourceLocation,
        reported: component.referenceLocation,
      },
      collector,
    );
  }

  /**
   * Names a location for a message.
   *
   * @param location - the location, or `null` when the node cannot be placed.
   * @returns `file:line`, or `an unknown location`.
   */
  describeLocation(location: ISpecLocation | null): string {
    return location === null ? 'an unknown location' : `${location.file}:${location.line}`;
  }
}
