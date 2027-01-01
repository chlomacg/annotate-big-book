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

/** Endings that make an address without "https://" or "www." a link. Others are more often a missing space or a file name. */
const ENDINGS = new Set(
  'com org net edu gov mil int info io dev app ai co uk ca au de fr nz ie eu xyz blog tv'.split(' '),
);
const BARE_ADDRESS = /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+([a-z]{2,})(?::\d+)?(?:[/?#]|$)/i;

export type FoundLink = { start: number; end: number; text: string; href: string };

/** The web addresses written out in some text, without the punctuation around them. */
export function findLinks(text: string): FoundLink[] {
  const found: FoundLink[] = [];
  for (const { 0: word, index } of text.matchAll(/[^\s—“”«»<>]+/g)) {
    const scheme = word.search(/https?:\/\//i);
    const skipped = scheme >= 0 ? scheme : word.match(/^[([{'"‘]*/)![0].length;
    let address = word.slice(skipped);
    // Keep a closing bracket that belongs to the address, as in /wiki/Serenity_(film).
    while (
      /[.,;:!?'"’\]}]$/.test(address) ||
      (address.endsWith(')') && address.split(')').length > address.split('(').length)
    ) {
      address = address.slice(0, -1);
    }
    if (scheme < 0) {
      const ending = address.match(BARE_ADDRESS)?.[1].toLowerCase();
      if (!ending || !(ENDINGS.has(ending) || /^www\../i.test(address))) continue;
    }
    const href = parseLink(address);
    const start = index + skipped;
    if (href) found.push({ start, end: start + address.length, text: address, href });
  }
  return found;
}
