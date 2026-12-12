import { createConformanceModule, ScriptedAction } from '@stainlex/conformance';
import { SpecPointerService } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { beforeAll, describe, expect, it } from 'vitest';

import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IApiModelSnapshot } from '../interfaces/i-api-model-snapshot.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import { FakeClock, FakeTimer } from '../test-support/fake-time.spec-support.js';
import { LoopbackOnlyHttpRequester } from '../test-support/loopback-only.spec-support.js';
import { ApiModelSnapshotService } from './api-model-snapshot.service.js';
import { BundledApiModelLoader } from './bundled-api-model-loader.service.js';
import { NodeHttpRequester } from './node.http-requester.js';
import { buildCardsApiModel, cardsStepContext } from './operation-model.spec-support.js';
import { RefusingScriptSandbox } from '../test-support/refusing-script-sandbox.spec-support.js';
import { StepExecutorService } from './step-executor.service.js';

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);
const snapshots = new ApiModelSnapshotService();
let apiModel: IMonitorApiModel;

beforeAll(async () => {
  apiModel = await buildCardsApiModel();
});

/** Writes the snapshot as the bundle does and reads it back. */
function roundTrip(model: IMonitorApiModel): IMonitorApiModel {
  const decoded = JSON.parse(JSON.stringify(snapshots.toSnapshot(model))) as IApiModelSnapshot;
  return snapshots.fromSnapshot(decoded);
}

describe('ApiModelSnapshotService (F48, task 1010)', () => {
  it('round-trips the SDK model of the basic fixture', () => {
    const decoded = roundTrip(apiModel);
    expect(decoded.model).toEqual(apiModel.model);
    expect(decoded.spec.bundledDocument).toEqual(apiModel.spec.bundledDocument);
    expect(decoded.spec.document).toEqual(apiModel.spec.document);
    expect(decoded.spec.openapiVersion).toBe(apiModel.spec.openapiVersion);
    expect(decoded.spec.sourceFiles).toEqual([]);
    expect(decoded.spec.positions.positionOf('/paths')).toBeNull();
  });

  it('writes the same snapshot bytes twice', async () => {
    const again = await buildCardsApiModel();
    expect(JSON.stringify(snapshots.toSnapshot(again))).toBe(
      JSON.stringify(snapshots.toSnapshot(apiModel)),
    );
  });

  it('runs a call step from the snapshot as from the built model', async () => {
    const loaded = await new BundledApiModelLoader(snapshots.toSnapshot(apiModel)).load({
      startDirectory: '.',
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
    });
    if (loaded === null) {
      throw new Error('the bundled loader returned no model');
    }
    const handle = await scriptedServer.start([
      {
        method: 'GET',
        path: '/cards/c1',
        responses: [{ action: ScriptedAction.respond, status: 200, body: { id: 'c1' } }],
      },
    ]);
    try {
      const clock = new FakeClock();
      const executor = new StepExecutorService(
        new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock)),
        new FakeTimer(clock),
        new RefusingScriptSandbox(),
        new SpecPointerService(),
      );
      const config: IMonitorStepConfig = {
        call: 'cards.retrieve',
        with: { card_id: 'c1' },
        assert: [{ matchesSchema: true }],
      };
      const run = (model: IMonitorApiModel): ReturnType<StepExecutorService['execute']> =>
        executor.execute(
          { config, index: 1, label: 'step', timeoutMs: 5000 },
          { ...cardsStepContext(model, { CARDS_TOKEN: 'tok' }), baseUrl: handle.origin },
          new AbortController().signal,
        );
      const fromSnapshot = await run(loaded);
      const fromBuilt = await run(apiModel);
      expect(fromSnapshot.result.status).toBe(MonitorStepStatus.passed);
      expect(fromSnapshot.result.status).toBe(fromBuilt.result.status);
      expect(fromSnapshot.operation?.specPointer).toBe(fromBuilt.operation?.specPointer);
    } finally {
      await handle.stop();
    }
  });
});
