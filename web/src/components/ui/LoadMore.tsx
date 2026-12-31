import { useEffect, useRef } from 'react';

export type More = {
  hasNext: boolean;
  loading: boolean;
  /** Why the last attempt at the next page failed. */
  error?: string;
  load: () => void;
};

/** Goes under a list. Asks for the next page while the end is still well below the screen. */
export function LoadMore({ hasNext, loading, error, load }: More) {
  const marker = useRef<HTMLDivElement>(null);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });

  useEffect(() => {
    if (!hasNext || loading || error || !marker.current) return;
    // Watching again after each page means a short page leads straight to the next.
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && latest.current(), {
      rootMargin: '0px 0px 1200px 0px',
    });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [hasNext, loading, error]);

  return (
    <div ref={marker} className="py-4 text-center text-sm text-muted-foreground" aria-live="polite">
      {error ? (
        <p role="alert" className="text-destructive">
          {error}{' '}
          <button type="button" className="cursor-pointer underline" onClick={load}>
            Try again
          </button>
        </p>
      ) : loading ? (
        'Loading more…'
      ) : (
        !hasNext && 'That’s everything.'
      )}
    </div>
  );
}
