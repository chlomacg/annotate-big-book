export type Toast = { id: number; message: string; kind: 'info' | 'error' };

let toasts: Toast[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function set(next: Toast[]) {
  toasts = next;
  listeners.forEach((listener) => listener());
}

export function dismissToast(id: number) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  set(toasts.filter((t) => t.id !== id));
}

function show(message: string, kind: Toast['kind']) {
  // The same message again (say, many requests failing at once) just restarts its timer.
  const id = toasts.find((t) => t.message === message)?.id ?? ++nextId;
  clearTimeout(timers.get(id));
  timers.set(
    id,
    setTimeout(() => dismissToast(id), kind === 'error' ? 8000 : 4000),
  );
  // Always publish, even for a repeat, so the Toaster can lift itself above a newly opened dialog.
  set([...toasts.filter((t) => t.id !== id), { id, message, kind }].slice(-3));
}

/** A short message at the bottom of the screen. Use `toast.error` for failures. */
export const toast = Object.assign((message: string) => show(message, 'info'), {
  error: (message: string) => show(message, 'error'),
});

export const toastStore = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => toasts,
};
