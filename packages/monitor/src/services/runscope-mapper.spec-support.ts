import type { IImportSite } from '../interfaces/i-import-site.js';
import { ImportItemBuilderService } from './import-item-builder.service.js';
import { ImportSecretService } from './import-secret.service.js';
import { JsonPathService } from './json-path.service.js';
import { LiteralRewriterService } from './literal-rewriter.service.js';
import { MonitorFileRewriterService } from './monitor-file-rewriter.service.js';
import { RunscopeAssertionMapperService } from './runscope-assertion-mapper.service.js';
import { RunscopeAuthMapperService } from './runscope-auth-mapper.service.js';
import { RunscopeEnvironmentMapperService } from './runscope-environment-mapper.service.js';
import { RunscopeExtractionMapperService } from './runscope-extraction-mapper.service.js';
import { RunscopeNotificationMapperService } from './runscope-notification-mapper.service.js';
import { RunscopePathMapperService } from './runscope-path-mapper.service.js';
import { RunscopePayloadMapperService } from './runscope-payload-mapper.service.js';
import { RunscopeScheduleMapperService } from './runscope-schedule-mapper.service.js';
import { RunscopeStepMapperService } from './runscope-step-mapper.service.js';
import { ScheduleService } from './schedule.service.js';
import { SecretShapeService } from './secret-shape.service.js';
import { TemplateParserService } from './template-parser.service.js';

const itemBuilder = new ImportItemBuilderService();
const importSecret = new ImportSecretService(
  new SecretShapeService(),
  new TemplateParserService(),
  itemBuilder,
  new MonitorFileRewriterService(new LiteralRewriterService()),
);
const pathMapper = new RunscopePathMapperService(itemBuilder, new JsonPathService());
export const authMapper = new RunscopeAuthMapperService(itemBuilder, importSecret);
const payloadMapper = new RunscopePayloadMapperService(itemBuilder, authMapper);
export const assertionMapper = new RunscopeAssertionMapperService(itemBuilder, pathMapper);
export const extractionMapper = new RunscopeExtractionMapperService(itemBuilder, pathMapper);
export const stepMapper = new RunscopeStepMapperService(
  itemBuilder,
  payloadMapper,
  assertionMapper,
  extractionMapper,
);
export const notificationMapper = new RunscopeNotificationMapperService(itemBuilder, importSecret);
export const environmentMapper = new RunscopeEnvironmentMapperService(
  itemBuilder,
  payloadMapper,
  authMapper,
  notificationMapper,
);
export const scheduleMapper = new RunscopeScheduleMapperService(
  itemBuilder,
  new ScheduleService(),
  environmentMapper,
);

/** The site of step 0 of a test called `checkout`. */
export const stepSite: IImportSite = { testName: 'checkout', stepIndex: 0, sourcePath: '/steps/0' };
