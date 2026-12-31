import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import bookJson from '@/bigBook.json';
import { formatPage } from '@/lib/post-editor/pages';
import { parsePage } from '@/lib/readerPages';
import { indexReader, searchReader, type ReaderHit } from '@/lib/readerSearch';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { toast } from './ui/toast';

const plainButton = 'shrink-0 cursor-pointer rounded-md px-3 text-sm text-muted-foreground hover:bg-muted';

export type Finder = 'search' | 'page';

const TITLES = bookJson.sections.map(({ chapterId, title }) => ({ id: chapterId, title }));

function highlight(range: Range | null) {
  if (!('highlights' in CSS)) return; // older browsers still scroll to the match
  if (range) CSS.highlights.set('reader-search', new Highlight(range));
  else CSS.highlights.delete('reader-search');
}

export function ReaderFind({
  open,
  contentRef,
  onClose,
}: {
  open: Finder | null;
  contentRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) {
      highlight(null);
      if (!dialog.current?.open) dialog.current?.showModal();
    } else dialog.current?.close();
  }, [open]);

  // A tap on the book puts the highlight away.
  useEffect(() => {
    const content = contentRef.current;
    const clear = () => highlight(null);
    content?.addEventListener('click', clear);
    return () => content?.removeEventListener('click', clear);
  }, [contentRef]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={open === 'page' ? 'Jump to page' : 'Search the book'}
      className="mx-auto mt-4 mb-auto w-[min(32rem,94vw)] max-w-none overflow-hidden rounded-xl border border-border bg-card p-0 font-sans text-card-foreground shadow-2xl backdrop:bg-black/50"
    >
      {open === 'page' && <JumpToPage contentRef={contentRef} onClose={onClose} />}
      {open === 'search' && <Search contentRef={contentRef} onClose={onClose} />}
    </dialog>
  );
}

type PanelProps = { contentRef: React.RefObject<HTMLDivElement | null>; onClose: () => void };

function JumpToPage({ contentRef, onClose }: PanelProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const jump = () => {
    const wanted = parsePage(value);
    if (wanted === null) return setError(`“${value}” isn’t a page number. Try 45, or a numeral like xi.`);

    const marks = [...(contentRef.current?.querySelectorAll<HTMLElement>('[data-page]') ?? [])];
    // Front matter and the main text are numbered separately.
    const same = marks.filter((m) => Math.sign(Number(m.dataset.page)) === Math.sign(wanted));
    const last = Math.max(...same.map((m) => Math.abs(Number(m.dataset.page))));
    const first = Math.min(...same.map((m) => Math.abs(Number(m.dataset.page))));
    const size = Math.abs(wanted);
    if (size < first || size > last) {
      const show = (n: number) => formatPage(n * Math.sign(wanted));
      return setError(`There’s no page ${formatPage(wanted)}. These pages run from ${show(first)} to ${show(last)}.`);
    }

    // The nearest marked page at or before it, where that page first appears.
    const nearest = same.filter((m) => Math.abs(Number(m.dataset.page)) <= size).pop()!.dataset.page;
    const target = same.find((m) => m.dataset.page === nearest)!;
    onClose();
    // After the dialog has closed and handed focus back, which can scroll.
    requestAnimationFrame(() => target.scrollIntoView());
    const landed = Number(target.dataset.page);
    if (landed !== wanted) {
      toast(`Page ${formatPage(wanted)} has no page mark here, so this is page ${formatPage(landed)}.`);
    }
  };

  return (
    <form
      className="flex flex-col gap-3 p-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        jump();
      }}
    >
      <label htmlFor="jump-page" className="font-semibold">
        Jump to page
      </label>
      <Input
        id="jump-page"
        autoFocus
        autoComplete="off"
        autoCapitalize="none"
        placeholder="e.g. 62 or xi"
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? 'jump-error' : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setError('');
        }}
      />
      {error && (
        <p id="jump-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={plainButton}>
          Cancel
        </button>
        <Button type="submit" disabled={!value.trim()}>
          Go
        </Button>
      </div>
    </form>
  );
}

/** Kept between openings, so you can step through the results. */
let lastQuery = '';

function Search({ contentRef, onClose }: PanelProps) {
  const [query, setQuery] = useState(lastQuery);
  const deferred = useDeferredValue(query);
  const [blocks, setBlocks] = useState<ReturnType<typeof indexReader>>([]);
  useEffect(() => {
    if (contentRef.current) setBlocks(indexReader(contentRef.current, TITLES));
  }, [contentRef]);
  const hits = useMemo(() => searchReader(blocks, deferred), [blocks, deferred]);

  const show = (hit: ReaderHit) => {
    onClose();
    requestAnimationFrame(() => {
      highlight(hit.range);
      const middle = hit.range.getBoundingClientRect().top - window.innerHeight / 3;
      window.scrollBy({ top: middle, behavior: 'instant' });
    });
  };

  return (
    <div className="flex max-h-[80dvh] flex-col">
      <div className="flex gap-2 border-b border-border p-3">
        <Input
          type="search"
          autoFocus
          aria-label="Search the book"
          placeholder="Search for words or a phrase…"
          value={query}
          onChange={(e) => {
            lastQuery = e.target.value;
            setQuery(e.target.value);
          }}
        />
        <button type="button" onClick={onClose} className={plainButton}>
          Close
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto">
        {deferred.trim().length > 1 && (
          <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
            {hits.length === 100
              ? 'First 100 matches'
              : hits.length
                ? `${hits.length} match${hits.length === 1 ? '' : 'es'}`
                : `No matches for “${deferred.trim()}”.`}
          </p>
        )}
        {hits.map((hit, i) => (
          <button
            type="button"
            key={i}
            onClick={() => show(hit)}
            className="block w-full cursor-pointer border-t border-border px-3 py-2 text-left hover:bg-muted"
          >
            <span className="block text-xs text-muted-foreground">
              {hit.chapter}
              {hit.page !== null && `, p. ${formatPage(hit.page)}`}
            </span>
            <span className="font-serif text-sm">
              …{hit.before}
              <mark className="bg-primary/25 text-foreground">{hit.match}</mark>
              {hit.after}…
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
