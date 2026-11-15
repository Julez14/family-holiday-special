import type { AppEnv } from './env';
import { AppError } from './errors';
import { NATIVE_INSPECTOR, NATIVE_RENDERER } from './native-protocol';
import { SESSION_HEADER, type MediaSessionKind } from './native-session-policy';

export interface NativeSession {
  id: string;
  fetch(request: Request): Promise<Response>;
}

// The callback must consume/save each response before returning. In particular,
// returning an unread Response would release the container too early.
export async function withNativeSession<T>(
  env: AppEnv,
  kind: MediaSessionKind,
  work: (session: NativeSession) => Promise<T>,
): Promise<T> {
  if (!('RENDERER' in env))
    throw new AppError(503, 'processing', 'Native media processing is unavailable.');
  const name = kind === 'inspector' ? NATIVE_INSPECTOR : NATIVE_RENDERER;
  const namespace = env.RENDERER;
  const id = crypto.randomUUID();
  try {
    await namespace.getByName(name).beginSession(id, kind);
    return await work({
      id,
      fetch: (request) => {
        const headers = new Headers(request.headers);
        headers.set(SESSION_HEADER, id);
        return namespace.getByName(name).fetch(new Request(request, { headers }));
      },
    });
  } finally {
    // Idempotent finish also covers begin succeeding remotely but losing its
    // acknowledgement. Fresh stubs allow retries after a broken RPC connection.
    let finished = false;
    for (let attempt = 0; attempt < 3 && !finished; attempt++) {
      try {
        await namespace.getByName(name).finishSession(id);
        finished = true;
      } catch {
        /* The persisted watchdog remains armed if all retries fail. */
      }
    }
    if (!finished) console.error(JSON.stringify({ event: 'native_session_finish_failed', kind }));
  }
}
