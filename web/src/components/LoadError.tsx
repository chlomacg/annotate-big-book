import { describeError } from '@/lib/errors';

/** Says what didn't load and why, with a way to try again. */
export function LoadError({
  what,
  error,
  retry,
  retrying,
}: {
  what: string;
  error: unknown;
  retry: () => void;
  retrying: boolean;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 py-4">
      <p className="text-sm text-destructive">
        {what}. {describeError(error)}
      </p>
      <button type="button" disabled={retrying} onClick={() => retry()} className="cursor-pointer text-sm underline">
        {retrying ? 'Trying again…' : 'Try again'}
      </button>
    </div>
  );
}
