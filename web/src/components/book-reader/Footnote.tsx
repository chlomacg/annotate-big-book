import { toGlobalIndex } from '@/lib/bookPositions';
import { useChapterContext } from '@/lib/hooks/useChapterContext';

export function Footnote({ symbol, index, children }: { symbol: string; index: number; children: React.ReactNode }) {
  const { chapterId } = useChapterContext();
  const globalIndex = toGlobalIndex(chapterId, index);

  return (
    <p className="mb-2 indent-4" data-global-index={globalIndex}>
      {symbol}: {children}
    </p>
  );
}
