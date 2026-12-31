import { useEffect, useId, useRef, useState } from 'react';

/** A button that opens a small panel. Closes on Escape, on a choice, or on a tap elsewhere. */
export function Menu({
  label,
  trigger,
  children,
  className = '',
  align = 'end',
}: {
  label: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Which edge of the button the panel lines up with. */
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // only the menu closes, not whatever it sits in
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className={className}
      // Tabbing out of the menu closes it too.
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="block cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {trigger}
      </button>
      {open && (
        <div
          id={panelId}
          onClick={(e) => (e.target as HTMLElement).closest('a, button') && setOpen(false)}
          className={`${align === 'end' ? 'right-0' : 'left-0'} absolute z-50 mt-1.5 min-w-44 rounded-lg border border-border bg-card p-1 text-card-foreground shadow-lg`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
