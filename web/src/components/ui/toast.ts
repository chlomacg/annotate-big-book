export type Toast = {
  id: number;
  message: string;
  kind: 'info' | 'error';
  /** A yes button, shown as a tick beside the ✕. */
  action?: { label: string; run: () => void };
};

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

const lifetime = (toast: Pick<Toast, 'kind' | 'action'>) => (toast.kind === 'error' || toast.action ? 8000 : 4000);

/** Stops the clock while someone is pointing at or focused on a toast. */
export const holdToast = (id: number) => clearTimeout(timers.get(id));

export function releaseToast(id: number) {
  const toast = toasts.find((t) => t.id === id);
  if (!toast) return;
  holdToast(id);
  timers.set(
    id,
    setTimeout(() => dismissToast(id), lifetime(toast)),
  );
}

function show(message: string, kind: Toast['kind'], action?: Toast['action']) {
  // The same message again (say, many requests failing at once) just restarts its timer.
  const id = toasts.find((t) => t.message === message)?.id ?? ++nextId;
  // Always publish, even for a repeat, so the Toaster can lift itself above a newly opened dialog.
  set([...toasts.filter((t) => t.id !== id), { id, message, kind, action }].slice(-3));
  releaseToast(id);
  return id;
}

/** A short message at the bottom of the screen. Use `toast.error` for failures and `toast.ask` for an offer. */
export const toast = Object.assign((message: string) => show(message, 'info'), {
  error: (message: string) => show(message, 'error'),
  ask: (message: string, action: NonNullable<Toast['action']>) => show(message, 'info', action),
});

export const toastStore = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => toasts,
};
