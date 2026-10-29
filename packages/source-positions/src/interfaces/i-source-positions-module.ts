import type { YamlSourceService } from '../services/yaml-source.service.js';

/**
 * The services the source-positions package wires up, handed to the composition root.
 */
export interface ISourcePositionsModule {
  /** Parses YAML or JSON bytes into data plus the source position of every node. */
  yamlSourceService: YamlSourceService;
}
