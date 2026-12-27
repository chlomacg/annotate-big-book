import { toGlobalIndex } from '@/lib/bookPositions';
import { useChapterContext } from '@/lib/hooks/useChapterContext';
import type React from 'react';

export function ListItem({ index, children }: { index: number; children: React.ReactNode }) {
  const { chapterId } = useChapterContext();
  const globalIndex = toGlobalIndex(chapterId, index);

  return (
    <li key={index} className="pl-4 pb-4" data-global-index={globalIndex}>
      {children}
    </li>
  );
}
