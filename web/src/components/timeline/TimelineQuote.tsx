import { useState } from 'react';
import { books } from '@/lib/post-editor/books';
import { resolveQuote, type QuoteRef } from '@/lib/post-editor/post';
import { QuoteText } from '../post-editor/QuoteText';
import { QuoteViewer } from './QuoteViewer';

/** A quote inside a post. The post stores only a reference; the words come from our copy of the book. */
export function TimelineQuote({ value }: { value: QuoteRef }) {
  const [viewing, setViewing] = useState(false);
  const quote = resolveQuote(books, value);

  if (!quote) {
    return (
      <p className="my-3 text-sm text-muted-foreground">
        This quote can’t be shown: it points to text that isn’t in this copy of the book.
      </p>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setViewing(true)}
        aria-label={`Read in context: ${quote.citation}`}
        className="my-3 block w-full cursor-pointer rounded-r-lg border-l-4 border-primary bg-muted px-4 py-3 text-left hover:bg-secondary"
      >
        <span className="block font-serif text-lg">
          “<QuoteText quote={quote} />”
        </span>
        <span className="mt-2 block text-sm text-muted-foreground">{quote.citation}</span>
      </button>
      {viewing && <QuoteViewer quoteRef={value} onClose={() => setViewing(false)} />}
    </>
  );
}
