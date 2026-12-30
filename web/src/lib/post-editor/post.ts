import type { PortableTextBlock } from '@portabletext/editor';
import type { Book } from './bookModel';
import { condense, parseRanges, type Quote } from './quote';

export const QUOTE_TYPE = 'bookQuote';

/** What the editor stores and the client submits: a reference into a book, never text. */
export type QuoteRef = { bookId: string; chapterId: string; ranges: string };

/** For display only. The server uses `verifyPost`, which is strict. */
export function resolveQuote(books: Book[], ref: Partial<QuoteRef>): Quote | null {
  const book = books.find((b) => b.id === ref.bookId);
  const chapter = book?.chapters.find((c) => c.id === ref.chapterId);
  if (!book || !chapter || typeof ref.ranges !== 'string') return null;
  const quote = condense(book, chapter, parseRanges(ref.ranges));
  return quote.text ? quote : null;
}

/** The payload to send to the server. */
export function toSubmission(body: PortableTextBlock[]) {
  return {
    body: body.map((block) => {
      if (block._type !== QUOTE_TYPE) return block;
      const { _type, _key, bookId, chapterId, ranges } = block as unknown as QuoteRef & { _type: string; _key: string };
      return { _type, _key, bookId, chapterId, ranges };
    }),
  };
}
