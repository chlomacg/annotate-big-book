import { useEffect, useRef, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { dismissToast, toastStore } from './toast';

export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get);
  const container = useRef<HTMLDivElement>(null);

  // A popover sits above open dialogs; showing it again moves it back to the top.
  useEffect(() => {
    const element = container.current;
    if (!element?.showPopover) return;
    if (element.matches(':popover-open')) element.hidePopover();
    if (toasts.length) element.showPopover();
  }, [toasts]);

  return (
    <div
      ref={container}
      popover="manual"
      className="fixed inset-x-0 top-auto bottom-4 mx-auto my-0 w-[min(24rem,calc(100vw-2rem))] overflow-visible border-0 bg-transparent p-0"
    >
      <div className="flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-3 rounded-lg border bg-card px-4 py-3 font-sans text-sm shadow-lg ${t.kind === 'error' ? 'border-destructive text-destructive' : 'border-border text-card-foreground'}`}
          >
            <span className="flex-1">{t.message}</span>
            <button type="button" aria-label="Dismiss" className="cursor-pointer" onClick={() => dismissToast(t.id)}>
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
