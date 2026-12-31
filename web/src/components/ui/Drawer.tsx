import { useEffect, useRef } from 'react';

/** A sheet from the bottom of the screen, on the native modal dialog. */
export function Drawer({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      // Dialogs opened from inside the drawer (quote picker, quote viewer) also send these events up.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={label}
      className="mx-auto mt-auto mb-0 h-[calc(100dvh-0.5rem)] max-h-none w-full max-w-2xl overflow-hidden rounded-t-2xl border border-border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/50 open:animate-slide-up motion-reduce:animate-none"
    >
      <div className="flex h-full flex-col">{children}</div>
    </dialog>
  );
}
