import { afterEach, describe, expect, it } from 'vitest';

import { MonitorNotificationStatus } from '../enums/monitor-notification-status.enum.js';
import type { ISlackMessage } from '../interfaces/i-slack-message.js';
import {
  createScriptedServer,
  FakeClock,
  FakeTimer,
  LoopbackOnlyHttpRequester,
  ScriptedAction,
  type IScriptedServerHandle,
} from '../test-support/monitor.spec-support.js';
import { NodeHttpRequester } from './node.http-requester.js';
import { NotificationService } from './notification.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';
import { WebhookSlackNotifier } from './webhook.slack-notifier.js';

const scriptedServer = createScriptedServer();
const signal = new AbortController().signal;
const stops: Array<() => Promise<void>> = [];
const noRedaction = { secrets: [] };

afterEach(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
});

/** Starts a fake Slack that answers each path's responses in order. */
async function startSlack(
  routes: Record<string, Array<{ status: number; headers?: Record<string, string> }>>,
): Promise<IScriptedServerHandle> {
  const handle = await scriptedServer.start(
    Object.entries(routes).map(([path, responses]) => ({
      method: 'POST',
      path,
      responses: responses.map((response) => ({
        action: ScriptedAction.respond,
        status: response.status,
        headers: response.headers,
        rawBody: 'ok',
      })),
    })),
  );
  stops.push(() => handle.stop());
  return handle;
}

/** The service over a real requester restricted to loopback and a timer on a fake clock. */
function buildService(): { service: NotificationService; timer: FakeTimer } {
  const clock = new FakeClock();
  const timer = new FakeTimer(clock);
  const requester = new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock));
  return {
    service: new NotificationService(
      new WebhookSlackNotifier(requester),
      timer,
      new SecretRedactionService(),
    ),
    timer,
  };
}

/** One message for the webhook held by `{{env.<name>}}`. */
function messageFor(name: string): ISlackMessage {
  return {
    webhookReference: `{{env.${name}}}`,
    body: { text: `run for ${name}`, attachments: [] },
  };
}

describe('NotificationService (F48, task 940)', () => {
  it('posts exactly one message per webhook per run', async () => {
    const slack = await startSlack({
      '/hooks/a': [{ status: 200 }],
      '/hooks/b': [{ status: 200 }],
    });
    const environment = {
      HOOK_A: `${slack.origin}/hooks/a`,
      HOOK_B: `${slack.origin}/hooks/b`,
    };
    const { service, timer } = buildService();
    const results = await service.deliver(
      [messageFor('HOOK_A'), messageFor('HOOK_B')],
      environment,
      noRedaction,
      signal,
    );
    expect(results.map(({ status }) => status)).toEqual([
      MonitorNotificationStatus.sent,
      MonitorNotificationStatus.sent,
    ]);
    const posts = slack.listRecordedRequests();
    expect(posts.map(({ path }) => path)).toEqual(['/hooks/a', '/hooks/b']);
    expect(JSON.parse(posts[0]?.body ?? '')).toEqual({ text: 'run for HOOK_A', attachments: [] });
    expect(timer.waits).toEqual([]);
  });

  it('sends no identifying header to Slack', async () => {
    const slack = await startSlack({ '/hooks/a': [{ status: 200 }] });
    const { service } = buildService();
    await service.deliver(
      [messageFor('HOOK_A')],
      { HOOK_A: `${slack.origin}/hooks/a` },
      noRedaction,
      signal,
    );
    const names = Object.keys(slack.listRecordedRequests()[0]?.headers ?? {});
    expect(names.filter((name) => name.startsWith('x-stainlex-monitor'))).toEqual([]);
    expect(slack.listRecordedRequests()[0]?.headers['user-agent'] ?? '').not.toContain(
      'stainlex-monitor',
    );
  });

  it("spaces two webhooks' posts independently", async () => {
    const slack = await startSlack({
      '/hooks/a': [{ status: 200 }, { status: 200 }],
      '/hooks/b': [{ status: 200 }],
    });
    const environment = {
      HOOK_A: `${slack.origin}/hooks/a`,
      HOOK_B: `${slack.origin}/hooks/b`,
    };
    const { service, timer } = buildService();
    await service.deliver(
      [messageFor('HOOK_A'), messageFor('HOOK_B'), messageFor('HOOK_A')],
      environment,
      noRedaction,
      signal,
    );
    expect(timer.waits).toEqual([1100]);
  });

  it('waits Retry-After then retries a 429 at most twice', async () => {
    const limited = { status: 429, headers: { 'retry-after': '3' } };
    const slack = await startSlack({ '/hooks/a': [limited, limited, limited, { status: 200 }] });
    const { service, timer } = buildService();
    const [result] = await service.deliver(
      [messageFor('HOOK_A')],
      { HOOK_A: `${slack.origin}/hooks/a` },
      noRedaction,
      signal,
    );
    expect(timer.waits).toEqual([3000, 3000]);
    expect(slack.listRecordedRequests()).toHaveLength(3);
    expect(result?.status).toBe(MonitorNotificationStatus.failed);
    expect(result?.reason).toBe('Slack answered HTTP 429');
  });

  it('waits 30 s when a 429 has no Retry-After', async () => {
    const slack = await startSlack({ '/hooks/a': [{ status: 429 }, { status: 200 }] });
    const { service, timer } = buildService();
    const [result] = await service.deliver(
      [messageFor('HOOK_A')],
      { HOOK_A: `${slack.origin}/hooks/a` },
      noRedaction,
      signal,
    );
    expect(timer.waits).toEqual([30_000]);
    expect(result?.status).toBe(MonitorNotificationStatus.sent);
  });

  it('caps Retry-After at 60 s', async () => {
    const slack = await startSlack({
      '/hooks/a': [{ status: 429, headers: { 'retry-after': '61' } }, { status: 200 }],
      '/hooks/b': [{ status: 429, headers: { 'retry-after': '60' } }, { status: 200 }],
    });
    const { service, timer } = buildService();
    const [over, at] = await service.deliver(
      [messageFor('HOOK_A'), messageFor('HOOK_B')],
      { HOOK_A: `${slack.origin}/hooks/a`, HOOK_B: `${slack.origin}/hooks/b` },
      noRedaction,
      signal,
    );
    expect(over).toEqual({
      webhook: '{{env.HOOK_A}}',
      status: MonitorNotificationStatus.failed,
      reason: 'Slack asked to retry after 61 s, over the 60 s limit',
    });
    expect(at?.status).toBe(MonitorNotificationStatus.sent);
    expect(timer.waits).toEqual([60_000]);
    expect(slack.listRecordedRequests().map(({ path }) => path)).toEqual([
      '/hooks/a',
      '/hooks/b',
      '/hooks/b',
    ]);
  });

  it('reports a failed delivery and exits 1 without throwing', async () => {
    const slack = await startSlack({ '/hooks/a': [{ status: 500 }] });
    const { service } = buildService();
    const results = await service.deliver(
      [messageFor('HOOK_A'), messageFor('HOOK_UNSET')],
      { HOOK_A: `${slack.origin}/hooks/a` },
      noRedaction,
      signal,
    );
    expect(results).toEqual([
      {
        webhook: '{{env.HOOK_A}}',
        status: MonitorNotificationStatus.failed,
        reason: 'Slack answered HTTP 500',
      },
      {
        webhook: '{{env.HOOK_UNSET}}',
        status: MonitorNotificationStatus.failed,
        reason: 'webhook names HOOK_UNSET, which is not set',
      },
    ]);
  });

  it('never prints the webhook URL', async () => {
    const url = 'http://127.0.0.1:1/services/T000/B000/secretwebhooktoken';
    const { service } = buildService();
    const results = await service.deliver(
      [messageFor('HOOK_A')],
      { HOOK_A: url },
      noRedaction,
      signal,
    );
    expect(results[0]?.status).toBe(MonitorNotificationStatus.failed);
    expect(JSON.stringify(results)).not.toContain('secretwebhooktoken');
    expect(JSON.stringify(results)).not.toContain(url);
  });
});
