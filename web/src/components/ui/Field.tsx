/** A labelled form control with help text and an error. The control should use `aria-describedby={`${id}-help`}`. */
export function Field({
  id,
  label,
  help,
  error,
  children,
}: {
  id: string;
  label: string;
  help: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={`text-sm font-medium ${error ? 'text-destructive' : ''}`}>
        {label}
      </label>
      {children}
      <p id={`${id}-help`} className="text-sm text-muted-foreground">
        {help}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
