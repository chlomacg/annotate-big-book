import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { toast } from '@/components/ui/toast';

const root = () => document.documentElement;
const listeners = new Set<() => void>();

function apply(dark: boolean) {
  root().classList.toggle('dark', dark);
  // The browser's own bars, on phones.
  const color = getComputedStyle(root()).getPropertyValue('--background').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  listeners.forEach((listener) => listener());
}

function toggleTheme() {
  const dark = !root().classList.contains('dark');
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  } catch {
    toast.error('Your theme choice won’t be remembered: this browser is blocking or out of storage.');
  }
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !document.startViewTransition) apply(dark);
  else document.startViewTransition(() => flushSync(() => apply(dark)));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useTheme() {
  const dark = useSyncExternalStore(subscribe, () => root().classList.contains('dark'));
  return { dark, toggleTheme };
}
