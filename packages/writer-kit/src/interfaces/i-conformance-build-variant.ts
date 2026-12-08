/**
 * One way a conformance driver's fixtures are built: a name and the target options the runner
 * overlays on each fixture's config before building it (M5 design §3.0.4 item 2, task 402).
 *
 * @remarks
 * Go builds every fixture twice, as `v1` (`{}`) and `v2` (`{ enable_v2: true }`); TypeScript and
 * Python have the one variant `default` with no options. Each variant's fixtures are built under
 * `.fixtures/<target>-<name>/`, and a `targetExceptions` entry's `buildVariant` names one of them.
 */
export interface IConformanceBuildVariant {
  /** The variant's name, such as `v2`; unique among the driver's variants. */
  name: string;
  /**
   * The options written at `targets.<target>.options.<key>` of each fixture's config, over the
   * fixture's own; empty when the variant changes nothing.
   */
  targetOptions: Readonly<Record<string, boolean | number | string>>;
}
