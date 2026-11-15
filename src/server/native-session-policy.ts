export const SESSION_HEADER = 'x-holiday-media-session';
// Hard deadlines, not renewable idle windows. These exceed the expected native
// operation time; expired work may be terminated. Fal inference is outside them.
export const SESSION_LIMIT_MS = { inspector: 3 * 60_000, renderer: 10 * 60_000 } as const;
export type MediaSessionKind = keyof typeof SESSION_LIMIT_MS;
