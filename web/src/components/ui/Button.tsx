export function Button({ className = '', type = 'button', ...props }: React.ComponentProps<'button'>) {
  return (
    <button
      type={type}
      className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
