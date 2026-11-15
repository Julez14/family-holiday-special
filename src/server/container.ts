import { Container } from '@cloudflare/containers';
import { SESSION_HEADER, SESSION_LIMIT_MS, type MediaSessionKind } from './native-session-policy';

export class MediaContainer extends Container {
  defaultPort = 8080;
  // The helper's idle counter is only a secondary safeguard. Application leases
  // and the watchdog below own shutdown, including abandoned response streams.
  sleepAfter = '30s';
  enableInternet = false;
  private stopping?: Promise<void>;

  constructor(ctx: DurableObjectState<{}>, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS media_sessions (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, expires_at INTEGER NOT NULL
    )`);
    ctx.blockConcurrencyWhile(() => this.armWatchdog());
  }

  async beginSession(id: string, kind: MediaSessionKind): Promise<void> {
    if (!/^[a-f0-9-]{36}$/.test(id) || !Object.hasOwn(SESSION_LIMIT_MS, kind))
      throw new Error('Invalid media session');
    // A new session cannot start while the previous generation is shutting down.
    while (this.stopping) await this.stopping;
    const existing = this.sessions().find((session) => session.id === id);
    if (existing && (existing.kind !== kind || existing.expires_at <= Date.now()))
      throw new Error('Media session expired');
    this.ctx.storage.sql.exec(
      'INSERT OR IGNORE INTO media_sessions(id,kind,expires_at) VALUES(?,?,?)',
      id,
      kind,
      Date.now() + SESSION_LIMIT_MS[kind],
    );
    // Persist the watchdog before permitting any work to start. Retrying begin
    // never extends the original deadline.
    await this.armWatchdog();
  }

  async finishSession(id: string): Promise<void> {
    this.ctx.storage.sql.exec('DELETE FROM media_sessions WHERE id=?', id);
    await this.armWatchdog();
    await this.stopIfUnused();
  }

  override async fetch(request: Request): Promise<Response> {
    const session = this.sessions().find((row) => row.id === request.headers.get(SESSION_HEADER));
    if (!session || session.expires_at <= Date.now())
      return Response.json({ error: 'Media session missing or expired' }, { status: 409 });
    // Never forward the internal session capability to Python.
    const headers = new Headers(request.headers);
    headers.delete(SESSION_HEADER);
    return super.fetch(
      new Request(request, {
        headers,
        signal: AbortSignal.any([
          request.signal,
          AbortSignal.timeout(Math.max(1, session.expires_at - Date.now())),
        ]),
      }),
    );
  }

  async sessionWatchdog(): Promise<void> {
    // This decision deliberately never reads the Container helper's inflight
    // counter. Schedule the next check first, so a failed destroy is retried.
    this.ctx.storage.sql.exec('DELETE FROM media_sessions WHERE expires_at<=?', Date.now());
    await this.armWatchdog();
    await this.stopIfUnused();
  }

  override async onActivityExpired(): Promise<void> {
    await this.sessionWatchdog();
  }

  private sessions() {
    return this.ctx.storage.sql
      .exec<{ id: string; kind: string; expires_at: number }>(
        'SELECT id,kind,expires_at FROM media_sessions',
      )
      .toArray();
  }

  private async armWatchdog(): Promise<void> {
    this.deleteSchedules('sessionWatchdog');
    await this.schedule(15, 'sessionWatchdog');
  }

  private async stopIfUnused(): Promise<void> {
    if (this.sessions().length) return;
    if (this.stopping) return this.stopping;
    this.stopping = this.stopContainer().finally(() => {
      this.stopping = undefined;
    });
    return this.stopping;
  }

  private async stopContainer(): Promise<void> {
    if (this.ctx.container?.running) {
      // Every valid consumer has released its outputs. Destroy also handles a
      // Python PID 1 ignoring SIGTERM and a leaked helper inflight counter.
      await this.destroy();
      if (this.ctx.container.running) throw new Error('Media container did not stop');
      console.log(JSON.stringify({ event: 'native_container_stopped', reason: 'no_sessions' }));
    }
    this.deleteSchedules('sessionWatchdog');
  }
}
