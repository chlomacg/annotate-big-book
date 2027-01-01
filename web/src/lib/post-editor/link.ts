import { LIMITS } from './limits';

/** The full address for what someone typed ("example.com" works), or null if it can't be linked to. Web addresses only. */
export function parseLink(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const typed = input.trim();
  if (!typed || /\s/.test(typed)) return null;
  // "example.com:8080" has a port, not a scheme.
  const hasScheme = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(typed);
  try {
    const url = new URL(hasScheme ? typed : `https://${typed}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    // A name and password can disguise where a link goes: https://google.com@evil.example
    if (url.username || url.password || !url.hostname.includes('.')) return null;
    return url.href.length <= LIMITS.linkLength ? url.href : null;
  } catch {
    return null;
  }
}
