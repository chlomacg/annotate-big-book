import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { dismissToast, holdToast, releaseToast, toastStore } from './toast';

/** Everything outside an open modal dialog can't be clicked, so the toasts have to live inside it. */
function useTopDialog(watching: boolean) {
  const [host, setHost] = useState<Element>(document.body);
  useEffect(() => {
    if (!watching) return;
    const find = () => setHost([...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body);
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] });
    return () => observer.disconnect();
  }, [watching]);
  return host;
}

export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get);
  const container = useRef<HTMLDivElement>(null);
  const host = useTopDialog(toasts.length > 0);

  // A popover sits above open dialogs; showing it again moves it back to the top.
  useEffect(() => {
    const element = container.current;
    if (!element?.showPopover) return;
    if (element.matches(':popover-open')) element.hidePopover();
    if (toasts.length) element.showPopover();
  }, [toasts, host]);

  return createPortal(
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
      </div>
    </div>,
    host,
  );
}
