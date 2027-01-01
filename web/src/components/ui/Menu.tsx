import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';

/** A button that opens a small panel. Use `CloseButton` for the choices inside that should close it. */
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
  return (
    <Popover className={className}>
      <PopoverButton
        aria-label={label}
        className="block cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {trigger}
      </PopoverButton>
      <PopoverPanel
        className={`${align === 'end' ? 'right-0' : 'left-0'} absolute z-50 mt-1.5 min-w-44 rounded-lg border border-border bg-card p-1 text-card-foreground shadow-lg`}
      >
        {children}
      </PopoverPanel>
    </Popover>
  );
}
