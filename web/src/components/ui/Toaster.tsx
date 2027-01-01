import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { dismissToast, holdToast, releaseToast, toastStore } from './toast';

/** Straight into `<body>`, where Headless UI leaves it usable while a dialog is open. */
export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get);

  return createPortal(
    <div className="fixed inset-x-0 bottom-4 z-100 mx-auto flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          onPointerEnter={() => holdToast(t.id)}
          onPointerLeave={() => releaseToast(t.id)}
          onFocus={() => holdToast(t.id)}
          onBlur={() => releaseToast(t.id)}
          className={`flex items-start gap-3 rounded-lg border bg-card px-4 py-3 font-sans text-sm shadow-lg ${t.kind === 'error' ? 'border-destructive text-destructive' : 'border-border text-card-foreground'}`}
        >
          <span className="flex-1 self-center">{t.message}</span>
          {t.action && (
            <button
              type="button"
              aria-label={t.action.label}
              title={t.action.label}
              className="-my-1 cursor-pointer rounded-md p-1.5 hover:bg-muted"
              onClick={() => {
                dismissToast(t.id);
                t.action!.run();
              }}
            >
              <Check className="size-5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            className="-my-1 cursor-pointer rounded-md p-1.5 hover:bg-muted"
            onClick={() => dismissToast(t.id)}
          >
            <X className="size-5" />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
