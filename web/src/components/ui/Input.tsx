import {
  Input as HeadlessInput,
  Textarea as HeadlessTextarea,
  type InputProps,
  type TextareaProps,
} from '@headlessui/react';

const boxClass =
  'w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring aria-invalid:border-destructive md:text-sm';

/** Inside a `<Field>`, its label and help text are attached automatically. */
export function Input({ className = '', ...props }: InputProps & { className?: string }) {
  return <HeadlessInput className={`h-9 ${boxClass} ${className}`} {...props} />;
}

export function Textarea({ className = '', ...props }: TextareaProps & { className?: string }) {
  return <HeadlessTextarea className={`py-2 ${boxClass} ${className}`} {...props} />;
}
