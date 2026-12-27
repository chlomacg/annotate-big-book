import { createContext, useContext } from 'react';
import { type BookProgressContextValue } from './BookProgressProvider';

export const BookProgressContext = createContext<BookProgressContextValue | null>(null);

export function useBookProgress() {
  const ctx = useContext(BookProgressContext);
  if (!ctx) throw new Error('useBookProgress must be used within BookProgressProvider');
  return ctx;
}
