import { createContext, useContext } from 'react';
import type { ChapterId } from '../utils';

export const ChapterContext = createContext<{ chapterId: ChapterId; progress: number /* 0-100 */ } | null>(null);

export function useChapterContext() {
  const ctx = useContext(ChapterContext);
  if (!ctx) throw new Error('Paragraph must be rendered inside Chapter');
  return ctx;
}
