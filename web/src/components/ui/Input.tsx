export function Input({ className = '', ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      className={`h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm ${className}`}
      {...props}
    />
  );
}
