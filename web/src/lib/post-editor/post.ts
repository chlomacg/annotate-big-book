import type { PortableTextBlock } from '@portabletext/editor';
import type { Book } from './bookModel';
import { parseLink } from './link';
import { condense, parseRanges, type Quote } from './quote';

export const QUOTE_TYPE = 'bookQuote';
/** A quote someone typed in, from anywhere. Nothing vouches for its wording or source. */
export const CUSTOM_QUOTE_TYPE = 'customQuote';
/** The name the editor also gives links in pasted text. */
export const LINK_TYPE = 'link';

/** What the editor stores and the client submits: a reference into a book, never text. */
export type QuoteRef = { bookId: string; chapterId: string; ranges: string };
export type CustomQuoteRef = { text: string; source?: string };

/** For display only. The server uses `verifyPost`, which is strict. */
export function resolveQuote(books: Book[], ref: Partial<QuoteRef>): Quote | null {
  const book = books.find((b) => b.id === ref.bookId);
  const chapter = book?.chapters.find((c) => c.id === ref.chapterId);
  if (!book || !chapter || typeof ref.ranges !== 'string') return null;
  const quote = condense(book, chapter, parseRanges(ref.ranges));
  return quote.text ? quote : null;
}

/** Drops links the server would refuse, such as email or relative ones in pasted text. The words stay. */
function cleanLinks(block: PortableTextBlock): PortableTextBlock {
  const { markDefs, children } = block as { markDefs?: { _key: string; href?: unknown }[]; children?: { marks?: string[] }[] };
  if (!markDefs?.length || !children) return block;
  const bad = new Set(markDefs.filter((def) => !parseLink(def.href)).map((def) => def._key));
  if (!bad.size) return block;
  return {
    ...block,
    markDefs: markDefs.filter((def) => !bad.has(def._key)),
    children: children.map((span) => ({ ...span, marks: span.marks?.filter((mark) => !bad.has(mark)) })),
  } as PortableTextBlock;
}

/** The payload to send to the server. */
export function toSubmission(body: PortableTextBlock[]) {
  return {
    body: body.map((block) => {
      if (block._type !== QUOTE_TYPE) return cleanLinks(block);
      const { _type, _key, bookId, chapterId, ranges } = block as unknown as QuoteRef & { _type: string; _key: string };
      return { _type, _key, bookId, chapterId, ranges };
    }),
  };
}
