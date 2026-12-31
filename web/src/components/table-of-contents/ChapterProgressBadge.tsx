import { cumulativeWordCountsByChapter, type ChapterId } from '@/lib/utils';
import { useBookProgress } from '@/lib/hooks/useBookProgress';

export function ChapterProgressBadge({ chapterId }: { chapterId: ChapterId }) {
  const { chapterProgresses } = useBookProgress();
  const lastParagraphRead = chapterProgresses.find((x) => x.chapter_id === chapterId)?.paragraph_index_last_read;

  const percentage = lastParagraphRead
    ? Math.round(
        (100 * cumulativeWordCountsByChapter[chapterId][lastParagraphRead]) /
          cumulativeWordCountsByChapter[chapterId].at(-1)!,
      )
    : 0;

  const greenMix = Math.pow(10_000 * percentage, 1 / 3);

  return (
    <span
      className="text-[0.75em] font-sans"
      style={{
        color: `color-mix(in oklab, var(--success) ${greenMix}%, var(--muted-foreground))`,
      }}
    >
      {percentage}%
    </span>
  );
}
