import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import type { AppEnv } from '../src/server/env';
import { SESSION_HEADER, SESSION_LIMIT_MS } from '../src/server/native-session-policy';
import { withNativeSession } from '../src/server/native-session';

// Exercise the real lease SQL and lifecycle decisions with a controlled native
// runtime. Deliberately leave the helper's request counter stuck above zero.
vi.mock('@cloudflare/containers', () => ({
  Container: class {
    protected ctx: DurableObjectState;
    constructor(ctx: DurableObjectState) {
      this.ctx = ctx;
    }
    deleteSchedules = vi.fn();
    schedule = vi.fn(async () => ({}));
    destroy = vi.fn(async () => {
      await this.ctx.container!.destroy();
    });
    async fetch(_request: Request) {
      this.ctx.container!.start();
      return new Response('native output');
    }
  },
}));
import { MediaContainer } from '../src/server/container';

function runtime() {
  const db = new DatabaseSync(':memory:');
  const ready: Promise<unknown>[] = [];
  const native = {
    running: false,
    start: vi.fn(() => {
      native.running = true;
    }),
    destroy: vi.fn(async () => {
      native.running = false;
    }),
  };
  const ctx = {
    container: native,
    storage: {
      sql: {
        exec(query: string, ...args: (string | number)[]) {
          const rows = db.prepare(query).all(...args);
          return { toArray: () => rows };
        },
      },
    },
    blockConcurrencyWhile(callback: () => Promise<unknown>) {
      ready.push(callback());
    },
  } as unknown as DurableObjectState<{}>;
  const instance = new MediaContainer(ctx, {} as Cloudflare.Env);
  return { db, native, instance, ctx, ready: Promise.all(ready) };
}
function request(id: string) {
  return new Request('http://renderer/health', { headers: { [SESSION_HEADER]: id } });
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('container session ownership', () => {
  it('stops immediately on completion even when the helper considers a request unfinished', async () => {
    const r = runtime();
    await r.ready;
    const id = crypto.randomUUID();
    await r.instance.beginSession(id, 'inspector');
    const response = await r.instance.fetch(request(id));
    expect(r.native.running).toBe(true);
    expect(await response.text()).toBe('native output');
    await r.instance.finishSession(id);
    expect(r.native.running).toBe(false);
    expect(r.native.destroy).toHaveBeenCalledTimes(1);
    await r.instance.finishSession(id);
    expect(r.native.destroy).toHaveBeenCalledTimes(1);
    r.db.close();
  });

  it('preserves overlapping sessions and temporary render files between requests', async () => {
    const r = runtime();
    await r.ready;
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    await r.instance.beginSession(a, 'renderer');
    await r.instance.beginSession(b, 'renderer');
    await (await r.instance.fetch(request(a))).text();
    await r.instance.finishSession(a);
    expect(r.native.destroy).not.toHaveBeenCalled();
    await (await r.instance.fetch(request(b))).text();
    await r.instance.finishSession(b);
    expect(r.native.running).toBe(false);
    r.db.close();
  });

  it('expires abandoned responses on a fixed deadline without extending it on retry', async () => {
    const r = runtime();
    await r.ready;
    const id = crypto.randomUUID();
    await r.instance.beginSession(id, 'inspector');
    await r.instance.fetch(request(id)); // The response is intentionally abandoned.
    vi.advanceTimersByTime(SESSION_LIMIT_MS.inspector - 1);
    await r.instance.beginSession(id, 'inspector');
    await r.instance.sessionWatchdog();
    expect(r.native.running).toBe(true);
    vi.advanceTimersByTime(1);
    await r.instance.sessionWatchdog();
    expect(r.native.running).toBe(false);
    expect((await r.instance.fetch(request(id))).status).toBe(409);
    r.db.close();
  });

  it('keeps a valid renderer session when an inspector lease expires', async () => {
    const r = runtime();
    await r.ready;
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    await r.instance.beginSession(a, 'inspector');
    await r.instance.beginSession(b, 'renderer');
    await (await r.instance.fetch(request(b))).text();
    vi.advanceTimersByTime(SESSION_LIMIT_MS.inspector);
    await r.instance.sessionWatchdog();
    expect(r.native.running).toBe(true);
    await r.instance.finishSession(b);
    expect(r.native.running).toBe(false);
    r.db.close();
  });

  it('retains deadlines across object reconstruction and cleans up orphan instances', async () => {
    const r = runtime();
    await r.ready;
    const id = crypto.randomUUID();
    await r.instance.beginSession(id, 'renderer');
    await (await r.instance.fetch(request(id))).text();
    const restored = new MediaContainer(r.ctx, {} as Cloudflare.Env);
    await restored.sessionWatchdog();
    expect(r.native.running).toBe(true);
    vi.advanceTimersByTime(SESSION_LIMIT_MS.renderer);
    await restored.sessionWatchdog();
    expect(r.native.running).toBe(false);
    r.native.running = true; // Pre-fix instance with no lease.
    await restored.sessionWatchdog();
    expect(r.native.running).toBe(false);
    r.db.close();
  });

  it('waits for shutdown before admitting a new session', async () => {
    const r = runtime();
    await r.ready;
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    await r.instance.beginSession(a, 'inspector');
    await (await r.instance.fetch(request(a))).text();
    let release!: () => void;
    r.native.destroy.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = () => {
            r.native.running = false;
            resolve();
          };
        }),
    );
    const finishing = r.instance.finishSession(a);
    await vi.waitFor(() => expect(release).toBeDefined());
    let admitted = false;
    const starting = r.instance.beginSession(b, 'renderer').then(() => {
      admitted = true;
    });
    await Promise.resolve();
    expect(admitted).toBe(false);
    release();
    await Promise.all([finishing, starting]);
    await (await r.instance.fetch(request(b))).text();
    expect(r.native.running).toBe(true);
    await r.instance.finishSession(b);
    r.db.close();
  });

  it('retries failed shutdown from the watchdog and rejects unleased work', async () => {
    const r = runtime();
    await r.ready;
    expect((await r.instance.fetch(request(crypto.randomUUID()))).status).toBe(409);
    expect(r.native.start).not.toHaveBeenCalled();
    const id = crypto.randomUUID();
    await r.instance.beginSession(id, 'inspector');
    await (await r.instance.fetch(request(id))).text();
    r.native.destroy.mockRejectedValueOnce(new Error('temporary runtime failure'));
    await expect(r.instance.finishSession(id)).rejects.toThrow('temporary runtime failure');
    await r.instance.sessionWatchdog();
    expect(r.native.running).toBe(false);
    r.db.close();
  });
});

describe('caller completion', () => {
  function binding() {
    const stub = {
      beginSession: vi.fn(async () => {}),
      finishSession: vi.fn(async (_id: string) => {}),
      fetch: vi.fn(async (r: Request) => new Response(r.headers.get(SESSION_HEADER))),
    };
    const env = { RENDERER: { getByName: () => stub } } as unknown as AppEnv;
    return { stub, env };
  }

  it('finishes only after response consumption and output saving', async () => {
    const { stub, env } = binding();
    await withNativeSession(env, 'renderer', async (session) => {
      const response = await session.fetch(new Request('http://renderer/render'));
      expect(await response.text()).toBe(session.id);
      expect(stub.finishSession).not.toHaveBeenCalled();
      await Promise.resolve(); // Simulated R2 save.
    });
    expect(stub.finishSession).toHaveBeenCalledTimes(1);
  });

  it('releases on processing errors and ambiguous begin acknowledgements', async () => {
    const { stub, env } = binding();
    await expect(
      withNativeSession(env, 'inspector', async () => {
        throw new Error('processing failed');
      }),
    ).rejects.toThrow('processing failed');
    expect(stub.finishSession).toHaveBeenCalledTimes(1);
    stub.beginSession.mockRejectedValueOnce(new Error('acknowledgement lost'));
    await expect(withNativeSession(env, 'inspector', async () => {})).rejects.toThrow(
      'acknowledgement lost',
    );
    expect(stub.finishSession).toHaveBeenCalledTimes(2);
  });

  it('retries idempotent completion and leaves failures to the deadline watchdog', async () => {
    const { stub, env } = binding();
    stub.finishSession.mockRejectedValue(new Error('connection lost'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(withNativeSession(env, 'inspector', async () => 'saved output')).resolves.toBe(
      'saved output',
    );
    expect(stub.finishSession).toHaveBeenCalledTimes(3);
    expect(new Set(stub.finishSession.mock.calls.map((call) => call[0])).size).toBe(1);
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'native_session_finish_failed',
        kind: 'inspector',
      }),
    );
  });
});
