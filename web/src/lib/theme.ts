import { useSyncExternalStore } from 'react';
import { toast } from '@/components/ui/toast';

const root = () => document.documentElement;
const listeners = new Set<() => void>();

const SLIDE_MS = 200; // how long the switch takes to slide, in ui/Toggle.tsx
/** What the switch shows. The page follows once it has slid. */
let wanted = root().classList.contains('dark');
let timer: ReturnType<typeof setTimeout> | undefined;

function apply(dark: boolean) {
  root().classList.toggle('dark', dark);
  // The browser's own bars, on phones.
  const color = getComputedStyle(root()).getPropertyValue('--background').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

function toggleTheme() {
  const dark = (wanted = !wanted);
  listeners.forEach((listener) => listener());
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  } catch {
    toast.error('Your theme choice won’t be remembered: this browser is blocking or out of storage.');
  }
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  clearTimeout(timer);
  if (still) return apply(dark);
  // Recolouring the whole book at the same moment would make the switch stutter on phones.
  timer = setTimeout(() => {
    if (root().classList.contains('dark') === dark) return;
    if (document.startViewTransition) document.startViewTransition(() => apply(dark));
    else apply(dark);
  }, SLIDE_MS);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useTheme() {
  const dark = useSyncExternalStore(subscribe, () => wanted);
  return { dark, toggleTheme };
}
