import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authClient, trpc } from '@/lib/backend';
import { type ChapterId } from '@/lib/utils';
import {
  CHAPTER_IDS,
  fromGlobalIndex,
  getLastParagraphIndex,
  toGlobalIndex,
  wordsBetweenGlobal,
} from '@/lib/bookPositions';
import { initialTrackerState, jumpToPosition, resetTimestamp, trackPosition, TUNING } from '@/lib/readingTracker';
import { useActiveParagraph } from './useActiveParagraph';
import { BookProgressContext } from './useBookProgress';

export type ChapterProgress = {
  user_id: string;
  chapter_id: ChapterId;
  paragraph_index_last_read: number;
  last_read_on: Date;
};

export type BookProgressContextValue = {
  chapterProgresses: ChapterProgress[];
  setChapterReadState: (chapterId: ChapterId, read: boolean) => void;
};

const EMPTY_PROGRESS: ChapterProgress[] = [];

export function BookProgressProvider({
  contentRef,
  children,
}: {
  contentRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const userId = authClient.useSession().data?.user?.id;
  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const { data } = useQuery(
    trpc.book.getAllReadingProgress.queryOptions(undefined, {
      staleTime: Infinity,
      meta: { action: 'Couldn’t load your reading progress' },
      enabled: userId !== undefined,
    }),
  );
  const chapterProgresses = (data as ChapterProgress[]) ?? EMPTY_PROGRESS;

  const { mutate } = useMutation({
    ...trpc.book.setReadingProgress.mutationOptions(),
    meta: { action: 'Your reading progress wasn’t saved' },
    scope: { id: 'reading-progress-book' },
    onSuccess: (_, mutationInput) => {
      const now = new Date();
      queryClient.setQueryData(trpc.book.getMostRecentlyReadChapter.queryKey(), () => ({
        chapter_id: mutationInput.chapterId,
        paragraph_index_last_read: mutationInput.paragraphIndexLastRead,
        last_read_on: now,
      }));

      queryClient.setQueryData(trpc.book.getAllReadingProgress.queryOptions(undefined).queryKey, (old) => {
        const updated = {
          user_id: userIdRef.current!,
          chapter_id: mutationInput.chapterId,
          paragraph_index_last_read: mutationInput.paragraphIndexLastRead,
          last_read_on: now,
        };

        if (!old || old.length === 0) return [updated];
        const matchIndex = old.findIndex((x) => x.chapter_id === mutationInput.chapterId);
        if (matchIndex >= 0) {
          const copy = [...old];
          copy[matchIndex] = updated;
          return copy;
        }
        return [...old, updated];
      });
    },
  });

  const tracker = useRef(initialTrackerState);
  const lastSavedChapter = useRef<ChapterId | null>(null);
  const pending = useRef<{ globalIndex: number; since: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const cancelPending = useCallback(() => {
    clearTimeout(timer.current);
    pending.current = null;
  }, []);

  const handleActiveParagraph = useCallback(
    (globalIndex: number) => {
      if (document.visibilityState !== 'visible') return;

      const now = Date.now();
      const since = pending.current?.since ?? now;
      pending.current = { globalIndex, since };

      clearTimeout(timer.current);
      timer.current = setTimeout(
        () => {
          pending.current = null;
          const result = trackPosition(tracker.current, globalIndex, Date.now(), wordsBetweenGlobal);
          tracker.current = result.state;

          if (!result.save || !userIdRef.current) return;

          const { chapterId, paragraphIndex } = fromGlobalIndex(globalIndex);

          // If we crossed into the next chapter contiguously, finish the previous chapter
          if (lastSavedChapter.current && lastSavedChapter.current !== chapterId) {
            const prevIdx = CHAPTER_IDS.indexOf(lastSavedChapter.current);
            const currIdx = CHAPTER_IDS.indexOf(chapterId);
            if (currIdx === prevIdx + 1) {
              mutate({
                chapterId: lastSavedChapter.current,
                paragraphIndexLastRead: getLastParagraphIndex(lastSavedChapter.current),
              });
            }
          }

          lastSavedChapter.current = chapterId;
          mutate({ chapterId, paragraphIndexLastRead: paragraphIndex });
        },
        Math.max(0, Math.min(TUNING.settleMs, since + TUNING.maxWaitMs - now)),
      );
    },
    [mutate],
  );

  useActiveParagraph(contentRef, handleActiveParagraph);

  useEffect(() => {
    const onVisibilityChange = () => {
      cancelPending();
      if (document.visibilityState === 'visible') {
        tracker.current = resetTimestamp(tracker.current, Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cancelPending();
    };
  }, [cancelPending]);

  const setChapterReadState = useCallback(
    (chapterId: ChapterId, read: boolean) => {
      if (!userIdRef.current) return;
      const targetIndex = read ? getLastParagraphIndex(chapterId) : 0;

      cancelPending();
      tracker.current = jumpToPosition(toGlobalIndex(chapterId, targetIndex), Date.now());
      lastSavedChapter.current = chapterId;
      mutate({ chapterId, paragraphIndexLastRead: targetIndex });
    },
    [cancelPending, mutate],
  );

  const value = useMemo(() => ({ chapterProgresses, setChapterReadState }), [chapterProgresses, setChapterReadState]);

  return <BookProgressContext value={value}>{children}</BookProgressContext>;
}
