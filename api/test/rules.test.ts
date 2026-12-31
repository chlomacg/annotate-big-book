import { describe, expect, it } from 'vitest';
import { parseDisplayName, parseHandle, RESERVED_HANDLES } from '../src/shared/profile';
import { onboardingRedirect } from '../src/shared/routing';

describe('handle rules', () => {
  it('trims and lowercases', () => {
    expect(parseHandle('  Some_One9 ')).toEqual({ ok: true, value: 'some_one9' });
  });
  it.each(['ab', 'a'.repeat(25), 'has space', 'dash-ed', 'émile', '\u212Aelvin', 'a@b.com'])('rejects %j', (input) => {
    expect(parseHandle(input).ok).toBe(false);
  });
  it('accepts the length limits', () => {
    expect(parseHandle('abc').ok).toBe(true);
    expect(parseHandle('a'.repeat(24)).ok).toBe(true);
  });
  it('rejects every reserved handle in any case', () => {
    for (const handle of RESERVED_HANDLES) expect(parseHandle(handle.toUpperCase()).ok).toBe(false);
  });
});

describe('display name rules', () => {
  it('trims', () => {
    expect(parseDisplayName('  Bill W ')).toEqual({ ok: true, value: 'Bill W' });
  });
  it.each(['', '   ', '\u200B\u200B', 'a\u202Eb', 'a\nb', 'x'.repeat(41)])('rejects %j', (input) => {
    expect(parseDisplayName(input).ok).toBe(false);
  });
  it('counts emoji as single characters', () => {
    expect(parseDisplayName('🙂'.repeat(40)).ok).toBe(true);
  });
});

describe('page redirects', () => {
  const incomplete = { onboarded: false };
  const done = { onboarded: true };
  it.each([
    ['/', incomplete, '/onboarding'],
    ['/social', incomplete, '/onboarding'],
    ['/onboarding', incomplete, null],
    ['/onboarding/', incomplete, null],
    ['/social', done, null],
    ['/onboarding', done, '/social'],
    ['/social', undefined, null],
    ['/onboarding', undefined, '/social'],
  ])('%s with %j goes to %s', (path, user, target) => {
    expect(onboardingRedirect(path, user)).toBe(target);
  });
});
