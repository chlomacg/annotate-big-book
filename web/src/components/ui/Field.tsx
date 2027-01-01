import { Description, Field as HeadlessField, Label } from '@headlessui/react';

/** A labelled form control with help text and an error, all announced together by screen readers. */
export function Field({
  label,
  help,
  error,
  children,
}: {
  label: string;
  help?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <HeadlessField className="flex flex-col gap-2">
      <Label className={`text-sm font-medium ${error ? 'text-destructive' : ''}`}>{label}</Label>
      {children}
      {help && <Description className="text-sm text-muted-foreground">{help}</Description>}
      {error && (
        <Description role="alert" className="text-sm text-destructive">
          {error}
        </Description>
      )}
    </HeadlessField>
  );
}
