import { cumulativeWordCountsByChapter, type ChapterId } from '@/lib/utils';

export type ChapterPosition = {
  chapterId: ChapterId;
  paragraphIndex: number;
};

// Assumes Object.keys preserves chapter order; pass an explicit ordered array if needed.
export const CHAPTER_IDS = Object.keys(cumulativeWordCountsByChapter) as ChapterId[];

type ChapterMeta = {
  chapterId: ChapterId;
  startGlobalIndex: number;
  paragraphCount: number;
  totalWords: number;
};

const chapterMetas: ChapterMeta[] = [];
const chapterMetaMap = new Map<ChapterId, ChapterMeta>();
let runningIndex = 0;

for (const chapterId of CHAPTER_IDS) {
  const counts = cumulativeWordCountsByChapter[chapterId];
  const meta: ChapterMeta = {
    chapterId,
    startGlobalIndex: runningIndex,
    paragraphCount: counts.length,
    totalWords: counts[counts.length - 1] ?? 0,
  };
  chapterMetas.push(meta);
  chapterMetaMap.set(chapterId, meta);
  runningIndex += counts.length;
}

export const TOTAL_PARAGRAPHS = runningIndex;

export function toGlobalIndex(chapterId: ChapterId, paragraphIndex: number): number {
  const meta = chapterMetaMap.get(chapterId);
  if (!meta) throw new Error(`Unknown chapterId: ${chapterId}`);
  return meta.startGlobalIndex + paragraphIndex;
}

export function fromGlobalIndex(globalIndex: number): ChapterPosition {
  const clamped = Math.max(0, Math.min(globalIndex, TOTAL_PARAGRAPHS - 1));
  // Binary search over chapters
  let lo = 0;
  let hi = chapterMetas.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const meta = chapterMetas[mid];
    if (clamped < meta.startGlobalIndex) {
      hi = mid - 1;
    } else if (clamped >= meta.startGlobalIndex + meta.paragraphCount) {
      lo = mid + 1;
    } else {
      return {
        chapterId: meta.chapterId,
        paragraphIndex: clamped - meta.startGlobalIndex,
      };
    }
  }
  const last = chapterMetas[chapterMetas.length - 1];
  return { chapterId: last.chapterId, paragraphIndex: last.paragraphCount - 1 };
}

export function getLastParagraphIndex(chapterId: ChapterId): number {
  return (chapterMetaMap.get(chapterId)?.paragraphCount ?? 1) - 1;
}

/** Cumulative words from the start of the book up to (not including) `globalIndex`. */
function cumulativeWordsAt(globalIndex: number): number {
  const { chapterId, paragraphIndex } = fromGlobalIndex(globalIndex);
  let total = 0;
  for (const meta of chapterMetas) {
    if (meta.chapterId === chapterId) {
      const counts = cumulativeWordCountsByChapter[chapterId];
      total += paragraphIndex > 0 ? counts[paragraphIndex - 1] : 0;
      break;
    }
    total += meta.totalWords;
  }
  return total;
}

/** Words in paragraphs [fromGlobal, toGlobal) across any number of chapters. */
export function wordsBetweenGlobal(fromGlobal: number, toGlobal: number): number {
  if (toGlobal <= fromGlobal) return 0;
  return cumulativeWordsAt(toGlobal) - cumulativeWordsAt(fromGlobal);
}
