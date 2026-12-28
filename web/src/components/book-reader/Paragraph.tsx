import { toGlobalIndex } from '@/lib/bookPositions';
import { useChapterContext } from '@/lib/hooks/useChapterContext';

export function Paragraph({
  className,
  index,
  children,
}: {
  className?: string;
  index: number;
  children: React.ReactNode;
}) {
  const { chapterId } = useChapterContext();
  const globalIndex = toGlobalIndex(chapterId, index);

  return (
    <p className={className ?? ''} data-global-index={globalIndex}>
      {children}
    </p>
  );
}
