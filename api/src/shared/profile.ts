// Rules for the public identity. Imported by both the API and the web app, so keep it free of dependencies.

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 24; // matches post.author_handle
export const DISPLAY_NAME_MAX = 40; // matches post.author_display_name

export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'admin',
  'administrator',
  'api',
  'auth',
  'feed',
  'login',
  'logout',
  'moderator',
  'onboarding',
  'settings',
  'signin',
  'signout',
  'signup',
  'social',
  'support',
  'trpc',
]);

type Result = { ok: true; value: string } | { ok: false; error: string };

export function parseHandle(input: string): Result {
  const trimmed = input.trim();
  const fail = (error: string): Result => ({ ok: false, error });

  if (trimmed.length < HANDLE_MIN) return fail(`Use at least ${HANDLE_MIN} characters.`);
  if (trimmed.length > HANDLE_MAX) return fail(`Use at most ${HANDLE_MAX} characters.`);
  // Checked before lowercasing: some non-ASCII characters lowercase into ASCII ones.
  if (!/^[A-Za-z0-9_]+$/.test(trimmed)) return fail('Use only letters A–Z, numbers and underscores.');

  const value = trimmed.toLowerCase();
  if (RESERVED_HANDLES.has(value)) return fail('That handle is reserved.');
  return { ok: true, value };
}

export function parseDisplayName(input: string): Result {
  const value = input.normalize('NFC').trim();
  const fail = (error: string): Result => ({ ok: false, error });

  // Control characters and text-direction overrides can disguise or break the layout around a name.
  if (/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(value)) return fail('That name has characters we can’t show.');
  // Rejects names made only of spaces and invisible characters.
  if (value.replace(/[\p{Z}\p{Cf}\u115F\u1160\u3164\uFFA0\u2800]/gu, '') === '') return fail('Enter a display name.');
  // Counted in code points, the same way Postgres counts varchar length.
  if ([...value].length > DISPLAY_NAME_MAX) return fail(`Use at most ${DISPLAY_NAME_MAX} characters.`);
  return { ok: true, value };
}
