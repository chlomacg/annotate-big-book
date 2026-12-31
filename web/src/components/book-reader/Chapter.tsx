import { authClient } from '@/lib/backend';
import { type ChapterId } from '@/lib/utils';
import { getLastParagraphIndex } from '@/lib/bookPositions';
import { useReadProgress } from '@/lib/hooks/useReadProgress';
import { usePromptLogin } from '@/lib/hooks/usePromptLogin';
import { useBookProgress } from '@/lib/hooks/useBookProgress';
import { ChapterContext } from '@/lib/hooks/useChapterContext';

export function Chapter({ id: chapterId, children }: { id: ChapterId; children: React.ReactNode }) {
  const { ref, progress } = useReadProgress();
  const { chapterProgresses, setChapterReadState } = useBookProgress();
  const notLoggedIn = !authClient.useSession().data;

  const promptLogin = usePromptLogin()({
    message: 'Log in to save your progress',
    description: "We'll mark this section read when you return",
  });

  const savedProgress = chapterProgresses.find((x) => x.chapter_id === chapterId);
  const isFullyRead = savedProgress?.paragraph_index_last_read === getLastParagraphIndex(chapterId);

  return (
    <div id={chapterId} ref={ref} className="flex flex-col scroll-mt-(--reader-nav-height) md:scroll-mt-0">
      <ChapterContext value={{ chapterId, progress }}>{children}</ChapterContext>

      <button
        onClick={() => {
          if (notLoggedIn) {
            promptLogin();
            return;
          }
          setChapterReadState(chapterId, !isFullyRead);
        }}
        className={`ml-auto mt-1 mb-4 py-1.5 px-3 text-base rounded-lg w-fit cursor-pointer font-sans ${
          isFullyRead ? 'text-muted-foreground bg-muted' : 'text-primary-foreground bg-primary'
        }`}
      >
        {isFullyRead ? 'Mark unread' : 'Mark read'}
      </button>
    </div>
  );
}
