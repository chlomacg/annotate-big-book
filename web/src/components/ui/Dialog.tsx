import { Dialog as HeadlessDialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { X } from 'lucide-react';

type DialogProps = {
  /** Names the dialog for screen readers, if it has no `DialogTitle`. */
  label?: string;
  /** Mount the dialog to open it, or pass this to have it fade in and out. */
  open?: boolean;
  onClose: () => void;
  /** Taps outside are ignored, for dialogs holding work that's easy to lose. Escape still closes. */
  keepOnTapOutside?: boolean;
  place?: 'center' | 'top' | 'bottom';
  /** The size and look of the box. */
  className: string;
  children: React.ReactNode;
};

const PLACES = {
  center: 'items-center justify-center',
  top: 'items-start justify-center pt-4',
  bottom: 'items-end justify-center',
};

/** A box over the page. It's drawn at the end of `<body>`, so it doesn't inherit the styles around it. */
export function Dialog({
  label,
  open = true,
  onClose,
  keepOnTapOutside = false,
  place = 'center',
  className,
  children,
}: DialogProps) {
  // A tap outside is one outside the panel, so a panel that fills the screen leaves no outside.
  const Screen = keepOnTapOutside ? DialogPanel : 'div';
  const Box = keepOnTapOutside ? 'div' : DialogPanel;
  return (
    <HeadlessDialog
      open={open}
      onClose={onClose}
      transition
      aria-label={label}
      className="relative z-70 text-foreground antialiased transition duration-200 data-closed:opacity-0"
    >
      <DialogBackdrop className="fixed inset-0 bg-black/50" />
      <Screen className={`fixed inset-0 flex ${PLACES[place]}`}>
        <Box className={`overflow-hidden border border-border shadow-2xl ${className}`}>{children}</Box>
      </Screen>
    </HeadlessDialog>
  );
}

/** A small centred box with a title and a close button. */
export function Modal({
  title,
  children,
  ...props
}: Pick<DialogProps, 'open' | 'onClose' | 'children'> & { title: string }) {
  return (
    <Dialog
      {...props}
      className="flex max-h-[94dvh] w-[min(28rem,92vw)] flex-col gap-3 overflow-y-auto rounded-lg bg-card p-5 font-sans text-card-foreground"
    >
      <div className="flex items-center justify-between">
        <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
        <button type="button" aria-label="Close" onClick={props.onClose} className="cursor-pointer rounded-md p-1">
          <X className="size-5" />
        </button>
      </div>
      {children}
    </Dialog>
  );
}

/** A sheet from the bottom of the screen. */
export function Drawer(props: Pick<DialogProps, 'label' | 'onClose' | 'children'>) {
  return (
    <Dialog
      {...props}
      place="bottom"
      className="flex h-[calc(100dvh-0.5rem)] w-full max-w-2xl animate-slide-up flex-col rounded-t-2xl bg-background motion-reduce:animate-none"
    />
  );
}
