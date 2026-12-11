import type { IImportSite } from '../interfaces/i-import-site.js';
import { ImportItemBuilderService } from './import-item-builder.service.js';
import { JsonPathService } from './json-path.service.js';
import { RunscopeAssertionMapperService } from './runscope-assertion-mapper.service.js';
import { RunscopeExtractionMapperService } from './runscope-extraction-mapper.service.js';
import { RunscopePathMapperService } from './runscope-path-mapper.service.js';
import { RunscopePayloadMapperService } from './runscope-payload-mapper.service.js';
import { RunscopeStepMapperService } from './runscope-step-mapper.service.js';

const itemBuilder = new ImportItemBuilderService();
const pathMapper = new RunscopePathMapperService(itemBuilder, new JsonPathService());
export const assertionMapper = new RunscopeAssertionMapperService(itemBuilder, pathMapper);
export const extractionMapper = new RunscopeExtractionMapperService(itemBuilder, pathMapper);
export const stepMapper = new RunscopeStepMapperService(
  itemBuilder,
  new RunscopePayloadMapperService(itemBuilder),
  assertionMapper,
  extractionMapper,
);

/** The site of step 0 of a test called `checkout`. */
export const stepSite: IImportSite = { testName: 'checkout', stepIndex: 0, sourcePath: '/steps/0' };
