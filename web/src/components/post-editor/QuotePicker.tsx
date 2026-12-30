import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { Book, Chapter } from '@/lib/post-editor/bookModel';
import { LIMITS } from '@/lib/post-editor/limits';
import { formatPage } from '@/lib/post-editor/pages';
import type { QuoteRef } from '@/lib/post-editor/post';
import { addRange, condense, parseRanges, serializeRanges, type Range } from '@/lib/post-editor/quote';
import { search, type Hit } from '@/lib/post-editor/search';
import { ChapterView } from './ChapterView';
import { QuoteText } from './QuoteText';

type Props = {
  books: Book[];
  initial?: QuoteRef; // set when editing an existing quote
  onSave: (ref: QuoteRef) => void;
  onClose: () => void;
};

type Open = { book: Book; chapter: Chapter; focus: Range | null };

export function QuotePicker({ books, initial, onSave, onClose }: Props) {
  const start = useMemo((): Open | null => {
    const book = books.find((b) => b.id === initial?.bookId);
    const chapter = book?.chapters.find((c) => c.id === initial?.chapterId);
    if (!book || !chapter) return null;
    return { book, chapter, focus: parseRanges(initial!.ranges)[0] ?? null };
  }, [books, initial]);

  const [open, setOpen] = useState<Open | null>(start);
  const [ranges, setRanges] = useState<Range[]>(() => (start ? parseRanges(initial!.ranges) : []));
  const [query, setQuery] = useState('');
  const [bookId, setBookId] = useState('');
  const deferred = useDeferredValue(query);
  const hits = useMemo(
    () => search(bookId ? books.filter((b) => b.id === bookId) : books, deferred),
    [books, bookId, deferred],
  );
  const quote = open && ranges.length ? condense(open.book, open.chapter, ranges) : null;

  const problem =
    ranges.length > LIMITS.passagesPerQuote
      ? `Use at most ${LIMITS.passagesPerQuote} passages per quote.`
      : ranges.reduce((sum, [a, b]) => sum + b - a + 1, 0) > LIMITS.wordsPerQuote
        ? `Use at most ${LIMITS.wordsPerQuote} words per quote.`
        : null;

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  /** One quote comes from one chapter, so switching chapters starts over. */
  const openChapter = (book: Book, chapter: Chapter, hit?: Hit) => {
    const same = open?.chapter === chapter;
    if (!same && ranges.length && !window.confirm('Start a new quote? Your current selection will be cleared.')) return;
    let next = same ? ranges : [];
    if (hit) next = addRange(next, hit.range, chapter);
    setRanges(next);
    setOpen({ book, chapter, focus: hit?.range ?? null });
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label="Select a quote"
      className="m-auto h-[90dvh] w-[min(64rem,95vw)] max-w-none overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50"
    >
      <div className="flex h-full flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for words or a phrase…"
            className="min-w-0 basis-full rounded-lg border border-input px-3 py-2 sm:flex-1 sm:basis-0"
          />
          <select
            value={bookId}
            onChange={(e) => setBookId(e.target.value)}
            aria-label="Book"
            className="min-w-0 flex-1 rounded-lg border border-input px-2 py-2 sm:flex-none"
          >
            <option value="">All books</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-muted-foreground hover:bg-muted">
            Cancel
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="max-h-48 shrink-0 overflow-y-auto border-b border-border md:max-h-none md:w-72 md:border-r md:border-b-0">
            {deferred.trim() ? (
              <>
                <p className="px-3 py-2 text-xs text-muted-foreground" role="status">
                  {hits.length === 100 ? 'First 100 matches' : `${hits.length} match${hits.length === 1 ? '' : 'es'}`}
                </p>
                {hits.map((hit) => {
                  const [a, b] = hit.range;
                  const page = hit.chapter.words[a].page;
                  const slice = (from: number, to: number) =>
                    hit.chapter.words
                      .slice(Math.max(0, from), to)
                      .map((w) => w.text)
                      .join(' ');
                  return (
                    <button
                      type="button"
                      key={`${hit.book.id}-${hit.chapter.id}-${a}`}
                      onClick={() => openChapter(hit.book, hit.chapter, hit)}
                      className="block w-full border-t border-border px-3 py-2 text-left hover:bg-muted"
                    >
                      <span className="block text-xs text-muted-foreground">
                        {hit.chapter.title}
                        {page !== null && `, p. ${formatPage(page)}`}
                      </span>
                      <span className="font-serif text-sm">
                        …{slice(a - 6, a)} <mark className="bg-primary/25 text-foreground">{slice(a, b + 1)}</mark>{' '}
                        {slice(b + 1, b + 7)}…
                      </span>
                    </button>
                  );
                })}
              </>
            ) : (
              books
                .filter((b) => !bookId || b.id === bookId)
                .map((book) => (
                  <div key={book.id} className="py-2">
                    <h3 className="px-3 py-1 text-xs font-semibold text-muted-foreground uppercase">{book.title}</h3>
                    {book.chapters
                      .filter((c) => c.words.length)
                      .map((chapter) => (
                        <button
                          type="button"
                          key={chapter.id}
                          onClick={() => openChapter(book, chapter)}
                          className={`block w-full px-3 py-1.5 text-left hover:bg-muted ${open?.chapter === chapter ? 'bg-secondary' : ''}`}
                        >
                          {chapter.title}
                        </button>
                      ))}
                  </div>
                ))
            )}
          </nav>

          <section className="min-h-0 flex-1 overflow-y-auto p-5">
            {open ? (
              <>
                <p className="mx-auto mb-4 max-w-2xl text-sm text-muted-foreground">
                  Click the first word, then the last word (click one word twice to take just that word). Repeat to add
                  passages. Click a highlight to remove it.
                </p>
                <ChapterView
                  key={`${open.book.id}-${open.chapter.id}`}
                  chapter={open.chapter}
                  selected={ranges}
                  focus={open.focus}
                  onAdd={(r) => setRanges((old) => addRange(old, r, open.chapter))}
                  onRemove={(r) => setRanges((old) => old.filter((x) => x[0] !== r[0]))}
                />
              </>
            ) : (
              <p className="text-muted-foreground">Search, or choose a chapter.</p>
            )}
          </section>
        </div>

        <footer className="flex flex-wrap items-end justify-end gap-3 border-t border-border bg-muted p-3">
          <div className="max-h-32 min-w-0 basis-full overflow-y-auto sm:flex-1 sm:basis-0" aria-live="polite">
            {quote ? (
              <>
                <p className="font-serif">
                  “<QuoteText quote={quote} />”
                </p>
                <p className="text-xs text-muted-foreground">{quote.citation}</p>
                {problem && (
                  <p role="alert" className="text-sm text-destructive">
                    {problem}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing selected yet.</p>
            )}
          </div>
          {quote && (
            <button
              type="button"
              onClick={() => setRanges([])}
              className="rounded-lg px-3 py-2 text-muted-foreground hover:bg-secondary"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            disabled={!quote || !!problem}
            onClick={() =>
              open && onSave({ bookId: open.book.id, chapterId: open.chapter.id, ranges: serializeRanges(ranges) })
            }
            className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-40"
          >
            {initial ? 'Update quote' : 'Insert quote'}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
