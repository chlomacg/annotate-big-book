const bar = 'rounded bg-secondary';

/** Grey placeholders in the shape of posts, shown while there is nothing to display yet. */
export function PostSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading posts">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          aria-hidden
          className="grid animate-pulse grid-cols-[max-content_auto] gap-x-4 gap-y-3 py-4 motion-reduce:animate-none"
        >
          <div className="size-9 rounded-full bg-secondary" />
          <div className="flex flex-col justify-center gap-2">
            <div className={`h-3 w-32 ${bar}`} />
            <div className={`h-2.5 w-20 ${bar}`} />
          </div>
          <div className="col-span-2 flex flex-col gap-2 sm:col-span-1 sm:col-start-2">
            <div className={`h-3 w-full ${bar}`} />
            <div className={`h-3 w-11/12 ${bar}`} />
            <div className={`h-3 w-2/3 ${bar}`} />
          </div>
        </div>
      ))}
    </div>
  );
}
