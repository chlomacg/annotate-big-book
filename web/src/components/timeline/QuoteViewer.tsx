import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { books } from '@/lib/post-editor/books';
import { formatPage } from '@/lib/post-editor/pages';
import type { QuoteRef } from '@/lib/post-editor/post';
import { normalizeRanges, parseRanges, type Range } from '@/lib/post-editor/quote';
import { ChapterView } from '../post-editor/ChapterView';

/** The quoted chapter, with every passage highlighted and buttons to jump between them. */
export function QuoteViewer({ quoteRef, onClose }: { quoteRef: QuoteRef; onClose: () => void }) {
  const chapter = books.find((b) => b.id === quoteRef.bookId)?.chapters.find((c) => c.id === quoteRef.chapterId);
  const passages = useMemo(
    () => (chapter ? normalizeRanges(parseRanges(quoteRef.ranges), chapter) : []),
    [chapter, quoteRef.ranges],
  );

  // A new object on every jump, so choosing the same passage again scrolls back to it.
  const [current, setCurrent] = useState<{ index: number; range: Range | null }>(() => ({
    index: 0,
    range: passages[0] ?? null,
  }));
  const jump = (index: number) => setCurrent({ index, range: [...passages[index]] });

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  if (!chapter || !passages.length) return null;

  const page = chapter.words[passages[current.index][0]].page;
  const stepClass = 'cursor-pointer rounded-lg p-2 hover:bg-secondary disabled:cursor-default disabled:opacity-30';

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      aria-label={`${chapter.title}, quoted passages`}
      className="m-auto h-[85dvh] w-[min(42rem,95vw)] max-w-none overflow-hidden rounded-2xl border border-border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/50"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-border px-4 py-2">
          <h2 className="min-w-0 flex-1 truncate font-semibold">{chapter.title}</h2>
          <a href={`/#${chapter.id}`} className="text-sm whitespace-nowrap underline">
            Open in reader
          </a>
          <button type="button" onClick={onClose} aria-label="Close" className={stepClass}>
            <X className="size-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
          <ChapterView chapter={chapter} selected={passages} focus={current.range} readOnly />
        </div>

        <footer className="flex items-center justify-between border-t border-border bg-muted px-2 py-2">
          <button
            type="button"
            onClick={() => jump(current.index - 1)}
            disabled={current.index === 0}
            aria-label="Previous passage"
            className={stepClass}
          >
            <ChevronLeft className="size-6" />
          </button>
          <button
            type="button"
            onClick={() => jump(current.index)}
            className="cursor-pointer text-sm"
            aria-live="polite"
          >
            Passage {current.index + 1} of {passages.length}
            {page !== null && ` · p. ${formatPage(page)}`}
          </button>
          <button
            type="button"
            onClick={() => jump(current.index + 1)}
            disabled={current.index === passages.length - 1}
            aria-label="Next passage"
            className={stepClass}
          >
            <ChevronRight className="size-6" />
          </button>
        </footer>
      </div>
    </dialog>
  );
}
