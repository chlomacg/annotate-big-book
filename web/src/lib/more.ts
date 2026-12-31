import { describeError } from '@/lib/errors';
import type { More } from '@/components/ui/LoadMore';

/** What `<LoadMore>` needs from an infinite query. */
export const moreOf = (query: {
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchNextPageError: boolean;
  error: unknown;
  fetchNextPage: (options: { cancelRefetch: boolean }) => unknown;
}): More => ({
  hasNext: query.hasNextPage,
  loading: query.isFetching,
  error: query.isFetchNextPageError ? `Couldn’t load more. ${describeError(query.error)}` : undefined,
  load: () => query.fetchNextPage({ cancelRefetch: false }),
});
